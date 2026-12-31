import com.sun.jdi.*;
import com.sun.jdi.connect.*;
import com.sun.jdi.event.*;
import com.sun.jdi.request.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import javax.tools.*;
import com.sun.source.tree.*;
import com.sun.source.util.JavacTask;

// The launch listener is loopback-only. Attach connects to the selected JVM.
class OrcaDebugger {
    private final BufferedReader input = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
    private final BlockingQueue<String> commands = new LinkedBlockingQueue<>();
    private final Map<String, Set<Integer>> lines = new HashMap<>();
    private VirtualMachine vm;
    private ThreadReference current;
    private EventSet held;
    private final Map<Integer,ObjectReference> references = new HashMap<>();
    private int pauseId, selected;
    private final Map<String,String[]> rules = new HashMap<>();
    private final Map<String,Integer> hits = new HashMap<>();
    private final List<ThreadReference> threads = new ArrayList<>();
    private String exceptionMode = "off", exceptionClass = "", reason = "", smart = "";
    private String[] breakpoints = {"breakpoints"};
    private static class FieldSpec {
        final String id, className, fieldName, mode;
        FieldSpec(String id, String className, String fieldName, String mode) {
            this.id = id; this.className = className; this.fieldName = fieldName; this.mode = mode;
        }
    }
    private static class MethodSpec {
        final String id, className, methodName, signature;
        final boolean entry, exit;
        MethodSpec(String id, String className, String methodName, String signature, boolean entry, boolean exit) {
            this.id = id; this.className = className; this.methodName = methodName;
            this.signature = signature; this.entry = entry; this.exit = exit;
        }
    }
    private static class Hit {
        final String kind, className, memberName, signature, oldValue, newValue;
        Hit(String kind, String className, String memberName, String signature, String oldValue, String newValue) {
            this.kind = kind; this.className = className; this.memberName = memberName;
            this.signature = signature; this.oldValue = oldValue; this.newValue = newValue;
        }
    }
    private final LinkedHashMap<String,FieldSpec> fieldSpecs = new LinkedHashMap<>();
    private final LinkedHashMap<String,MethodSpec> methodSpecs = new LinkedHashMap<>();
    private final LinkedHashMap<String,String> specialStatus = new LinkedHashMap<>();
    private final Map<String,String> specialDetail = new HashMap<>();
    private final Set<String> specialTypesInstalled = new HashSet<>();
    private MethodEntryRequest smartEntryRequest;
    private boolean bulkSpecials;
    private String hitKind, hitClass, hitMember, hitSignature, hitOld, hitNew;

    public static void main(String[] args) throws Exception {
        try {
            new OrcaDebugger().run(args);
        } catch (VMDisconnectedException ignored) {}
    }

    private void listen() throws Exception {
        ListeningConnector listener = Bootstrap.virtualMachineManager().listeningConnectors().stream()
            .filter(c -> c.name().equals("com.sun.jdi.SocketListen")).findFirst().orElseThrow();
        var args = listener.defaultArguments();
        args.get("localAddress").setValue("127.0.0.1");
        args.get("port").setValue("0");
        args.get("timeout").setValue("180000");
        String address = listener.startListening(args);
        System.out.println("port " + address.substring(address.lastIndexOf(':') + 1));
        try {
            vm = listener.accept(args);
        } finally {
            listener.stopListening(args);
        }
    }

    private void run(String[] endpoint) throws Exception {
        if (endpoint.length == 2) {
            AttachingConnector connector = Bootstrap.virtualMachineManager().attachingConnectors().stream()
                .filter(c -> c.name().equals("com.sun.jdi.SocketAttach")).findFirst().orElseThrow();
            var args = connector.defaultArguments();
            args.get("hostname").setValue(endpoint[0]);
            args.get("port").setValue(endpoint[1]);
            args.get("timeout").setValue("10000");
            vm = connector.attach(args);
            System.out.println("running");
        } else listen();
        Thread reader = new Thread(() -> {
            try {
                String line;
                while ((line = input.readLine()) != null) commands.add(line);
            } catch (IOException ignored) {}
            commands.add("quit");
        });
        reader.setDaemon(true);
        reader.start();
        command(commands.take());
        while (true) {
            String line;
            while ((line = commands.poll()) != null) {
                try {
                    command(line);
                } catch (Exception ex) {
                    System.out.println("error " + encode(ex.toString()));
                }
            }
            if (current != null) {
                Thread.sleep(35);
                continue;
            }
            EventSet events = vm.eventQueue().remove(60);
            if (events == null) continue;
            for (Event event : events) {
                if (event instanceof VMDeathEvent || event instanceof VMDisconnectEvent) return;
                if (event instanceof ClassPrepareEvent) install(((ClassPrepareEvent) event).referenceType());
                if (event instanceof VMStartEvent) System.out.println("running");
                boolean shouldPause = false;
                String nextReason = "";
                Hit nextHit = null;
                if (event instanceof BreakpointEvent) {
                    if (!stopAt((BreakpointEvent)event)) continue;
                    shouldPause = true;
                } else if (event instanceof StepEvent) {
                    shouldPause = true;
                } else if (event instanceof ExceptionEvent) {
                    shouldPause = true;
                    nextReason = ((ExceptionEvent)event).exception().referenceType().name();
                } else if (event instanceof MethodEntryEvent) {
                    MethodEntryEvent entry = (MethodEntryEvent)event;
                    if (entry.request() == smartEntryRequest && entry.method().name().equals(smart)) {
                        shouldPause = true;
                    } else {
                        MethodSpec spec = findMethodSpec(entry.method(), true);
                        if (spec == null) continue;
                        shouldPause = true;
                        nextHit = new Hit("method-entry", entry.method().declaringType().name(),
                            entry.method().name(), methodDisplay(entry.method()), "", "");
                    }
                } else if (event instanceof MethodExitEvent) {
                    MethodExitEvent exit = (MethodExitEvent)event;
                    MethodSpec spec = findMethodSpec(exit.method(), false);
                    if (spec == null) continue;
                    shouldPause = true;
                    nextHit = new Hit("method-exit", exit.method().declaringType().name(),
                        exit.method().name(), methodDisplay(exit.method()), "", "");
                } else if (event instanceof ModificationWatchpointEvent) {
                    ModificationWatchpointEvent watch = (ModificationWatchpointEvent)event;
                    Field field = watch.field();
                    shouldPause = true;
                    nextHit = new Hit("field-write", field.declaringType().name(), field.name(),
                        field.typeName(), valueText(watch.valueCurrent()), valueText(watch.valueToBe()));
                } else if (event instanceof AccessWatchpointEvent) {
                    AccessWatchpointEvent watch = (AccessWatchpointEvent)event;
                    Field field = watch.field();
                    shouldPause = true;
                    nextHit = new Hit("field-read", field.declaringType().name(), field.name(),
                        field.typeName(), "", valueText(watch.valueCurrent()));
                }
                if (shouldPause) {
                    reason = nextReason;
                    if (nextHit == null) clearHit(); else setHit(nextHit);
                    current = ((LocatableEvent) event).thread();
                    held = events;
                }
            }
            if (current == null) events.resume();
            else {
                clearSteps();
                snapshot(0);
            }
        }
    }

    private boolean stopAt(BreakpointEvent event) {
        String key = (String)event.request().getProperty("point");
        String[] rule = rules.get(key);
        if (rule == null) return false;
        int hit = hits.merge(key, 1, Integer::sum);
        if (!rule[2].equals("0") && hit != Integer.parseInt(rule[2])) return false;
        try {
            var eval = new ReadExpression(event.thread().frame(0));
            if (!rule[3].isEmpty() && !eval.condition(decode(rule[3]))) return false;
            if (rule[4].isEmpty()) return true;
            var matcher = java.util.regex.Pattern.compile("\\{([^{}]+)\\}").matcher(decode(rule[4]));
            StringBuilder line = new StringBuilder();
            while (matcher.find()) {
                String value = String.valueOf(eval.evaluate(matcher.group(1)));
                matcher.appendReplacement(line, java.util.regex.Matcher.quoteReplacement(value));
            }
            System.out.println("log " + encode(matcher.appendTail(line).toString()));
        } catch (Exception | StackOverflowError ex) {
            System.out.println("error " + encode("Breakpoint " + key + ": " + ex));
            return rule[4].isEmpty();
        }
        return false;
    }

    private void clearSteps() {
        var requests = vm.eventRequestManager();
        requests.deleteEventRequests(new ArrayList<>(requests.stepRequests()));
        if (smartEntryRequest != null) {
            try {
                requests.deleteEventRequest(smartEntryRequest);
            } catch (Exception ignored) {}
            smartEntryRequest = null;
        }
        smart = "";
    }

    private void clearSpecialRequests() {
        var manager = vm.eventRequestManager();
        manager.deleteEventRequests(new ArrayList<>(manager.accessWatchpointRequests()));
        manager.deleteEventRequests(new ArrayList<>(manager.modificationWatchpointRequests()));
        List<EventRequest> remove = new ArrayList<>();
        for (MethodEntryRequest request : manager.methodEntryRequests()) {
            if (request != smartEntryRequest) remove.add(request);
        }
        for (MethodExitRequest request : manager.methodExitRequests()) remove.add(request);
        manager.deleteEventRequests(remove);
        specialTypesInstalled.clear();
    }

    private void rebuildPrepareRequests() {
        var manager = vm.eventRequestManager();
        manager.deleteEventRequests(new ArrayList<>(manager.classPrepareRequests()));
        Set<String> filters = new LinkedHashSet<>();
        if (!exceptionMode.equals("off") && !exceptionClass.isEmpty()) filters.add(exceptionClass);
        for (String name : lines.keySet()) {
            filters.add(name);
            filters.add(name + "$*");
        }
        for (FieldSpec spec : fieldSpecs.values()) filters.add(spec.className);
        for (MethodSpec spec : methodSpecs.values()) filters.add(spec.className);
        for (String filter : filters) {
            try {
                ClassPrepareRequest request = manager.createClassPrepareRequest();
                request.addClassFilter(filter);
                request.setSuspendPolicy(EventRequest.SUSPEND_ALL);
                request.enable();
            } catch (Exception ignored) {}
        }
    }

    private void configure(String[] parts) {
        var manager = vm.eventRequestManager();
        System.out.println("binding");
        manager.deleteAllBreakpoints();
        manager.deleteEventRequests(new ArrayList<>(manager.classPrepareRequests()));
        breakpoints = parts;
        lines.clear();
        manager.deleteEventRequests(new ArrayList<>(manager.exceptionRequests()));
        exceptionMode = parts[1];
        exceptionClass = decode(parts[2].substring(1));
        if (!exceptionMode.equals("off") && exceptionClass.isEmpty()) addException(null);
        var old = new HashMap<>(rules);
        rules.clear();
        for (int i = 3; i < parts.length; i++) {
            String[] pair = parts[i].split(":", -1);
            String name = new String(Base64.getDecoder().decode(pair[0]), StandardCharsets.UTF_8);
            String key = name + ":" + pair[1];
            rules.put(key, pair);
            if (!Arrays.equals(old.get(key), pair)) hits.remove(key);
            lines.computeIfAbsent(name, k -> new HashSet<>()).add(Integer.parseInt(pair[1]));
        }
        rebuildPrepareRequests();
        for (ReferenceType type : vm.allClasses()) {
            if (type.isPrepared()) install(type);
        }
    }

    private void addException(ReferenceType type) {
        var manager = vm.eventRequestManager();
        if (manager.exceptionRequests().stream().anyMatch(r -> Objects.equals(r.exception(),type))) return;
        var request = manager.createExceptionRequest(type, !exceptionMode.equals("uncaught"), !exceptionMode.equals("caught"));
        request.setSuspendPolicy(EventRequest.SUSPEND_ALL);
        request.enable();
    }

    private void install(ReferenceType type) {
        if (!exceptionMode.equals("off") && type.name().equals(exceptionClass)) addException(type);
        Set<Integer> targets = lines.get(type.name().split("\\$", 2)[0]);
        if (targets != null) {
            for (int line : targets) {
                try {
                    List<Location> locations = type.locationsOfLine(line);
                    if (locations.isEmpty()) continue;
                    Location loc = locations.get(0);
                    var manager = vm.eventRequestManager();
                    if (manager.breakpointRequests().stream().anyMatch(r -> r.location().equals(loc))) continue;
                    BreakpointRequest request = manager.createBreakpointRequest(loc);
                    request.putProperty("point", type.name().split("\\$", 2)[0] + ":" + line);
                    request.setSuspendPolicy(EventRequest.SUSPEND_ALL);
                    request.enable();
                    System.out.println("bound " + encode(type.name() + ":" + line));
                } catch (AbsentInformationException | ClassNotPreparedException ignored) {}
            }
        }
        installSpecialType(type, true);
    }

    private boolean hasSpecialSpec(ReferenceType type) {
        for (FieldSpec spec : fieldSpecs.values()) if (spec.className.equals(type.name())) return true;
        for (MethodSpec spec : methodSpecs.values()) if (spec.className.equals(type.name())) return true;
        return false;
    }

    private void installSpecialType(ReferenceType type, boolean emit) {
        if (!hasSpecialSpec(type) || !specialTypesInstalled.add(type.name())) return;
        var manager = vm.eventRequestManager();
        for (FieldSpec spec : fieldSpecs.values()) {
            if (!spec.className.equals(type.name())) continue;
            Field field = null;
            try {
                for (Field candidate : type.allFields()) {
                    if (candidate.name().equals(spec.fieldName)) {
                        field = candidate;
                        break;
                    }
                }
            } catch (Exception ignored) {}
            if (field == null) {
                setSpecial(spec.id, "unsupported", "field-not-found", emit);
                continue;
            }
            try {
                boolean installed = false;
                if (spec.mode.equals("write") || spec.mode.equals("readWrite")) {
                    ModificationWatchpointRequest request = manager.createModificationWatchpointRequest(field);
                    request.putProperty("specialId", spec.id);
                    request.setSuspendPolicy(EventRequest.SUSPEND_ALL);
                    request.enable();
                    installed = true;
                }
                if (spec.mode.equals("read") || spec.mode.equals("readWrite")) {
                    AccessWatchpointRequest request = manager.createAccessWatchpointRequest(field);
                    request.putProperty("specialId", spec.id);
                    request.setSuspendPolicy(EventRequest.SUSPEND_ALL);
                    request.enable();
                    installed = true;
                }
                if (installed) {
                    setSpecial(spec.id, "bound",
                        field.declaringType().name() + "." + field.name() + " : " + field.typeName(), emit);
                } else {
                    setSpecial(spec.id, "unsupported", "field-not-found", emit);
                }
            } catch (Throwable ex) {
                setSpecial(spec.id, "unsupported", "unsupported: " + ex.getClass().getSimpleName(), emit);
            }
        }
        boolean needEntry = false, needExit = false;
        for (MethodSpec spec : methodSpecs.values()) {
            if (!spec.className.equals(type.name())) continue;
            List<Method> matched = new ArrayList<>();
            try {
                for (Method method : type.methods()) {
                    if (method.name().equals(spec.methodName) && methodSignatureMatches(spec.signature, method)) {
                        matched.add(method);
                    }
                }
            } catch (Exception ignored) {}
            if (matched.isEmpty()) {
                setSpecial(spec.id, "unsupported", "method-not-found", emit);
                continue;
            }
            if (spec.entry) needEntry = true;
            if (spec.exit) needExit = true;
            StringBuilder detail = new StringBuilder();
            for (Method method : matched) {
                if (detail.length() > 0) detail.append(", ");
                String display = methodDisplay(method);
                if (detail.length() + display.length() > 500) break;
                detail.append(display);
            }
            setSpecial(spec.id, "bound", detail.toString(), emit);
        }
        try {
            if (needEntry) {
                MethodEntryRequest request = manager.createMethodEntryRequest();
                request.addClassFilter(type.name());
                request.putProperty("special", "entry");
                request.setSuspendPolicy(EventRequest.SUSPEND_ALL);
                request.enable();
            }
            if (needExit) {
                MethodExitRequest request = manager.createMethodExitRequest();
                request.addClassFilter(type.name());
                request.putProperty("special", "exit");
                request.setSuspendPolicy(EventRequest.SUSPEND_ALL);
                request.enable();
            }
        } catch (Throwable ex) {
            for (MethodSpec spec : methodSpecs.values()) {
                if (spec.className.equals(type.name())) {
                    setSpecial(spec.id, "unsupported", "unsupported: " + ex.getClass().getSimpleName(), emit);
                }
            }
        }
    }

    private void setSpecial(String id, String status, String detail, boolean emit) {
        String nextDetail = detail == null ? "" : detail;
        String previousStatus = specialStatus.get(id);
        String previousDetail = specialDetail.get(id);
        specialStatus.put(id, status);
        specialDetail.put(id, nextDetail);
        if (emit && !bulkSpecials && (!Objects.equals(previousStatus, status) || !Objects.equals(previousDetail, nextDetail))) {
            emitSpecial(id);
        }
    }

    private void emitSpecial(String id) {
        System.out.println("special " + encode(id) + " " + specialStatus.getOrDefault(id, "pending")
            + " " + encode(specialDetail.getOrDefault(id, "")));
    }

    private void parseFieldSpecs(String[] parts) {
        fieldSpecs.clear();
        for (int i = 1; i < parts.length; i++) {
            String[] tokens = parts[i].split(":", -1);
            if (tokens.length != 4) continue;
            try {
                String id = decode(tokens[0]).trim();
                String className = decode(tokens[1]).trim();
                String fieldName = decode(tokens[2]).trim();
                String mode = tokens[3];
                if (id.isEmpty() || id.length() > 512 || className.isEmpty() || className.length() > 512
                    || fieldName.isEmpty() || fieldName.length() > 512) continue;
                if (!List.of("write", "read", "readWrite").contains(mode)) continue;
                fieldSpecs.put(id, new FieldSpec(id, className, fieldName, mode));
                if (fieldSpecs.size() >= 128) break;
            } catch (IllegalArgumentException ignored) {}
        }
    }

    private void parseMethodSpecs(String[] parts) {
        methodSpecs.clear();
        for (int i = 1; i < parts.length; i++) {
            String[] tokens = parts[i].split(":", -1);
            if (tokens.length != 6) continue;
            try {
                String id = decode(tokens[0]).trim();
                String className = decode(tokens[1]).trim();
                String methodName = decode(tokens[2]).trim();
                String signature = decode(tokens[3]).trim();
                boolean entry = tokens[4].equals("1");
                boolean exit = tokens[5].equals("1");
                if (id.isEmpty() || id.length() > 512 || className.isEmpty() || className.length() > 512
                    || methodName.isEmpty() || methodName.length() > 512 || signature.length() > 1024
                    || (!entry && !exit)) continue;
                methodSpecs.put(id, new MethodSpec(id, className, methodName, signature, entry, exit));
                if (methodSpecs.size() >= 128) break;
            } catch (IllegalArgumentException ignored) {}
        }
    }

    private void reloadSpecials() {
        clearSpecialRequests();
        rebuildPrepareRequests();
        specialStatus.clear();
        specialDetail.clear();
        for (FieldSpec spec : fieldSpecs.values()) {
            specialStatus.put(spec.id, "pending");
            specialDetail.put(spec.id, spec.className);
        }
        for (MethodSpec spec : methodSpecs.values()) {
            specialStatus.put(spec.id, "pending");
            specialDetail.put(spec.id, spec.className);
        }
        bulkSpecials = true;
        try {
            for (ReferenceType type : vm.allClasses()) {
                if (type.isPrepared()) installSpecialType(type, false);
            }
        } finally {
            bulkSpecials = false;
        }
        System.out.println("special-reset");
        for (String id : specialStatus.keySet()) emitSpecial(id);
    }

    private String methodDisplay(Method method) {
        StringBuilder text = new StringBuilder(method.name()).append("(");
        List<String> names = method.argumentTypeNames();
        for (int i = 0; i < names.size(); i++) {
            if (i > 0) text.append(", ");
            text.append(simpleTypeName(names.get(i)));
        }
        return text.append(")").toString();
    }

    private String simpleTypeName(String type) {
        String suffix = "";
        while (type.endsWith("[]")) {
            suffix += "[]";
            type = type.substring(0, type.length() - 2);
        }
        int dot = type.lastIndexOf('.');
        if (dot >= 0) type = type.substring(dot + 1);
        return type + suffix;
    }

    private String normalizeTypeName(String type) {
        String value = type.trim().replaceAll("\\s+", "");
        int generic = value.indexOf('<');
        if (generic >= 0) value = value.substring(0, generic);
        value = value.replace("...", "[]");
        String suffix = "";
        while (value.endsWith("[]")) {
            suffix += "[]";
            value = value.substring(0, value.length() - 2);
        }
        int dot = value.lastIndexOf('.');
        if (dot >= 0) value = value.substring(dot + 1);
        return value + suffix;
    }

    private boolean methodSignatureMatches(String configured, Method method) {
        String raw = configured == null ? "" : configured.trim();
        if (raw.isEmpty()) return true;
        String descriptor = method.signature();
        if (raw.equals(descriptor)) return true;
        int close = descriptor.indexOf(')');
        if (close > 0 && raw.equals(descriptor.substring(0, close + 1))) return true;
        String params = raw;
        if (params.startsWith("(")) params = params.substring(1);
        if (params.endsWith(")")) params = params.substring(0, params.length() - 1);
        params = params.trim();
        List<String> expected = params.isEmpty() ? List.of() : Arrays.asList(params.split(",", -1));
        List<String> actual = method.argumentTypeNames();
        if (expected.size() != actual.size()) return false;
        for (int i = 0; i < expected.size(); i++) {
            String want = expected.get(i);
            String have = actual.get(i);
            if (!want.equals(have) && !normalizeTypeName(want).equals(normalizeTypeName(have))) return false;
        }
        return true;
    }

    private MethodSpec findMethodSpec(Method method, boolean entry) {
        String className = method.declaringType().name();
        for (MethodSpec spec : methodSpecs.values()) {
            if (!spec.className.equals(className)) continue;
            if (entry ? !spec.entry : !spec.exit) continue;
            if (!spec.methodName.equals(method.name())) continue;
            if (!methodSignatureMatches(spec.signature, method)) continue;
            return spec;
        }
        return null;
    }

    private void setHit(Hit hit) {
        hitKind = hit.kind;
        hitClass = hit.className;
        hitMember = hit.memberName;
        hitSignature = hit.signature;
        hitOld = hit.oldValue;
        hitNew = hit.newValue;
    }

    private void clearHit() {
        hitKind = null;
        hitClass = null;
        hitMember = null;
        hitSignature = null;
        hitOld = null;
        hitNew = null;
    }

    private void command(String line) throws Exception {
        String[] parts = line.split(" ");
        String action = parts[0];
        if (action.equals("ask")) {
            try {
                String result = parts[2].equals("reload") ? reload(parts) : inspect(parts);
                System.out.println("result " + parts[1] + " ok " + result);
            } catch (Exception | LinkageError | StackOverflowError ex) {
                System.out.println("result " + parts[1] + " error " + encode(ex.toString()));
            }
            return;
        }
        if (action.equals("quit")) {
            vm.dispose();
            System.exit(0);
        }
        if (action.equals("breakpoints")) {
            configure(parts);
            return;
        }
        if (action.equals("watchpoints")) {
            parseFieldSpecs(parts);
            reloadSpecials();
            return;
        }
        if (action.equals("methods")) {
            parseMethodSpecs(parts);
            reloadSpecials();
            return;
        }
        if (action.equals("pause") && current == null) {
            vm.suspend();
            clearSteps();
            reason = "";
            clearHit();
            int best = -1;
            for (ThreadReference t : vm.allThreads()) {
                try {
                    if (t.frameCount() == 0) continue;
                    int score = t.name().equals("main") ? 2 : 0;
                    for (StackFrame frame : t.frames()) {
                        if (lines.containsKey(frame.location().declaringType().name())) score += 4;
                    }
                    if (score > best) {
                        current = t;
                        best = score;
                    }
                } catch (IncompatibleThreadStateException ignored) {}
            }
            if (current == null) vm.resume();
            else snapshot(0);
            return;
        }
        if (current == null) return;
        if (action.equals("thread")) {
            var next = threads.get(Integer.parseInt(parts[1]));
            if (next.frameCount() > 0) {
                current = next;
                snapshot(0);
            }
            return;
        }
        if (action.equals("frame")) {
            snapshot(Integer.parseInt(parts[1]));
            return;
        }
        if (!action.equals("continue")) {
            int depth;
            switch (action) {
                case "smart":
                case "stepOver": depth = StepRequest.STEP_OVER; break;
                case "stepOut": depth = StepRequest.STEP_OUT; break;
                case "stepInto": depth = StepRequest.STEP_INTO; break;
                default: return;
            }
            clearSteps();
            if (action.equals("smart")) {
                smart = decode(parts[1]);
                var enter = vm.eventRequestManager().createMethodEntryRequest();
                enter.addThreadFilter(current);
                for (String pattern : List.of("java.*","javax.*","jdk.*","sun.*","com.sun.*")) enter.addClassExclusionFilter(pattern);
                enter.putProperty("smart", "1");
                enter.setSuspendPolicy(EventRequest.SUSPEND_ALL);
                enter.enable();
                smartEntryRequest = enter;
            }
            StepRequest step = vm.eventRequestManager().createStepRequest(current, StepRequest.STEP_LINE, depth);
            for (String prefix : List.of("java.*","javax.*","sun.*","jdk.*","com.sun.*")) {
                step.addClassExclusionFilter(prefix);
            }
            step.addCountFilter(1);
            step.setSuspendPolicy(EventRequest.SUSPEND_ALL);
            step.enable();
        }
        current = null;
        threads.clear();
        references.clear();
        clearHit();
        if (held != null) held.resume();
        else vm.resume();
        held = null;
        System.out.println("running");
    }

    private static String encode(String value) {
        return Base64.getEncoder().encodeToString((value == null ? "" : value).getBytes(StandardCharsets.UTF_8));
    }

    private String reload(String[] parts) throws Exception {
        if (!vm.canRedefineClasses()) throw new UnsupportedOperationException("HotSwap unavailable on this JVM");
        Map<ReferenceType,byte[]> changes = new HashMap<>();
        for (int i = 3; i < parts.length; i++) {
            int split = parts[i].indexOf(':');
            String name = decode(parts[i].substring(0, split));
            List<ReferenceType> loaded = vm.classesByName(name);
            if (loaded.size() != 1 || !loaded.get(0).isPrepared())
                throw new IllegalStateException("Class not loaded or ambiguous: " + name + ". Retry after loading or restart.");
            changes.put(loaded.get(0), Base64.getDecoder().decode(parts[i].substring(split + 1)));
        }
        vm.suspend();
        try {
            try {
                vm.redefineClasses(changes);
            } catch (UnsupportedOperationException | LinkageError e) {
                throw new IllegalArgumentException("Restart required for structural changes: " + e.getMessage());
            }
            try {
                configure(breakpoints);
                if (current != null) snapshot(selected);
            } catch (Exception ex) {
                System.out.println("error " + encode("Refresh after HotSwap: " + ex));
            }
        } finally {
            vm.resume();
        }
        return Integer.toString(changes.size());
    }

    private String inspect(String[] parts) throws Exception {
        if (current == null || Integer.parseInt(parts[2]) != pauseId)
            throw new IllegalStateException("Stack frame changed");
        if (parts[3].equals("modify")) return modify(parts);
        if (parts[3].equals("evaluate")) {
            String expression = decode(parts[4]);
            Object value = new ReadExpression(current.frame(selected)).evaluate(expression);
            return "0" + variable(expression, value);
        }
        int refId = Integer.valueOf(parts[4]);
        ObjectReference obj = references.get(refId);
        if (obj == null) throw new IllegalArgumentException("Unknown object");
        int start = Integer.parseInt(parts[5]);
        StringBuilder values = new StringBuilder();
        int count;
        if (obj instanceof ArrayReference) {
            ArrayReference array = (ArrayReference)obj;
            count = array.length();
            int i = start;
            for (Value v : array.getValues(start, Math.min(count - start, 50)))
                values.append(variable("[" + (i++) + "]", v));
        } else {
            List<Field> fields = new ArrayList<>(obj.referenceType().allFields());
            fields.sort(Comparator.comparing(Field::isStatic)
                .thenComparing(f -> f.name().startsWith("CGLIB$") || f.isSynthetic()));
            count = fields.size();
            var page = fields.subList(start, start + Math.min(50, count - start));
            var data = obj.getValues(page);
            String owner = obj.referenceType().name();
            for (Field f : page) {
                String declared = f.typeName();
                String target = null;
                if (isEditableType(declared) && !f.isStatic()) {
                    target = "field:" + refId + ":" + f.name();
                }
                values.append(variable((f.isStatic() ? "static " : "") + f.name(), data.get(f),
                    owner, f.name(), declared, target));
            }
        }
        return (count - start > 50 ? "1" : "0") + values;
    }

    private String modify(String[] parts) throws Exception {
        if (current == null || Integer.parseInt(parts[2]) != pauseId)
            throw new IllegalStateException("Stack frame changed");
        String target = decode(parts[4]);
        String input = decode(parts[5]);
        if (target.length() > 4096 || input.length() > 8192)
            throw new IllegalArgumentException("Invalid value");
        StackFrame frame = current.frame(selected);
        String typeName;
        Value previous;
        Value replacement;
        if (target.startsWith("local:")) {
            String name = target.substring("local:".length());
            LocalVariable local = frame.visibleVariableByName(name);
            if (local == null) throw new IllegalArgumentException("Unknown variable: " + name);
            typeName = local.typeName();
            if (!isEditableType(typeName))
                throw new IllegalArgumentException("Unsupported value type: " + typeName);
            previous = frame.getValue(local);
            replacement = mirrorValue(typeName, input);
            frame.setValue(local, replacement);
        } else if (target.startsWith("field:")) {
            String[] token = target.split(":", -1);
            if (token.length != 3) throw new IllegalArgumentException("Unknown field");
            ObjectReference object = references.get(Integer.valueOf(token[1]));
            if (object == null) throw new IllegalArgumentException("Unknown object");
            Field field = findField(object.referenceType(), token[2]);
            if (field == null) throw new IllegalArgumentException("Unknown field: " + token[2]);
            typeName = field.typeName();
            if (!isEditableType(typeName))
                throw new IllegalArgumentException("Unsupported value type: " + typeName);
            previous = object.getValue(field);
            replacement = mirrorValue(typeName, input);
            object.setValue(field, replacement);
        } else if (target.startsWith("static:")) {
            throw new IllegalArgumentException("Static fields are read-only");
        } else {
            throw new IllegalArgumentException("Unknown variable: " + target);
        }
        return encode(valueText(previous)) + ":" + encode(valueText(replacement)) + ":" + encode(typeName);
    }

    private Field findField(ReferenceType type, String name) {
        for (Field field : type.allFields()) {
            if (field.name().equals(name)) return field;
        }
        return null;
    }

    private boolean isEditableType(String typeName) {
        return List.of("boolean", "byte", "char", "short", "int", "long", "float", "double", "java.lang.String")
            .contains(typeName);
    }

    private Value mirrorValue(String typeName, String input) {
        try {
            switch (typeName) {
                case "boolean":
                    String bool = input.trim();
                    if (!bool.equals("true") && !bool.equals("false"))
                        throw new NumberFormatException();
                    return vm.mirrorOf(Boolean.parseBoolean(bool));
                case "byte":
                    return vm.mirrorOf(Byte.parseByte(input.trim()));
                case "short":
                    return vm.mirrorOf(Short.parseShort(input.trim()));
                case "int":
                    return vm.mirrorOf(Integer.parseInt(input.trim()));
                case "long":
                    return vm.mirrorOf(Long.parseLong(input.trim()));
                case "float":
                    return vm.mirrorOf(Float.parseFloat(input.trim()));
                case "double":
                    return vm.mirrorOf(Double.parseDouble(input.trim()));
                case "char":
                    if (input.length() != 1) throw new IllegalArgumentException();
                    return vm.mirrorOf(input.charAt(0));
                case "java.lang.String":
                    if (input.length() > 4096) throw new IllegalArgumentException();
                    return vm.mirrorOf(input);
                default:
                    throw new UnsupportedOperationException();
            }
        } catch (IllegalArgumentException | UnsupportedOperationException ex) {
            throw new IllegalArgumentException("Invalid value for " + typeName + ": " + input);
        }
    }

    private String valueText(Value value) {
        if (value == null) return "null";
        if (value instanceof StringReference) {
            String text = ((StringReference)value).value();
            return "\"" + text.substring(0, Math.min(text.length(), 512)) + (text.length() > 512 ? "..." : "") + "\"";
        }
        if (value instanceof CharValue) return "'" + ((CharValue)value).value() + "'";
        if (value instanceof ObjectReference) {
            ObjectReference object = (ObjectReference)value;
            return object.referenceType().name() + "@" + object.uniqueID();
        }
        return String.valueOf(value);
    }

    private static String decode(String token) {
        return new String(Base64.getDecoder().decode(token), StandardCharsets.UTF_8);
    }

    private String variable(String name, Object v) {
        return variable(name, v, null, null, null, null);
    }

    private String variable(String name, Object v, String ownerType, String fieldName,
                            String declaredType, String target) {
        String text;
        int ref = 0;
        String objectId = "";
        if (v instanceof StringReference || v instanceof String) {
            String s = v instanceof StringReference ? ((StringReference)v).value() : (String)v;
            text = "\"" + s.substring(0, Math.min(s.length(), 512)) + (s.length() > 512 ? "..." : "") + "\"";
        } else if (v instanceof ObjectReference) {
            ObjectReference object = (ObjectReference)v;
            objectId = Long.toString(object.uniqueID());
            text = object.referenceType().name() + "@" + object.uniqueID();
            if (object instanceof ArrayReference)
                text = object.referenceType().name() + " length=" + ((ArrayReference)object).length();
            if (references.size() < 10000) {
                ref = references.size() + 1;
                references.put(ref, object);
            }
        } else {
            text = String.valueOf(v);
        }
        return " v:" + encode(name) + ":" + encode(text) + ":" + ref + ":" + objectId
            + ":" + encode(ownerType) + ":" + encode(fieldName) + ":" + encode(declaredType)
            + ":" + encode(target);
    }

    private void snapshot(int index) throws Exception {
        int count = Math.min(80, current.frameCount());
        if (index < 0 || index >= count) return;
        selected = index;
        references.clear();
        List<StackFrame> stack = current.frames(0, count);
        StringBuilder message = new StringBuilder("paused " + encode(current.name()) + " " + index + " " + (++pauseId));
        if (threads.isEmpty()) {
            threads.add(current);
            for (ThreadReference t : vm.allThreads()) {
                if (threads.size() >= 512) break;
                try {
                    if (!t.equals(current) && t.isSuspended() && t.frameCount() > 0) threads.add(t);
                } catch (IncompatibleThreadStateException | ObjectCollectedException ignored) {}
            }
        }
        for (ThreadReference t : threads) message.append(" t:").append(encode(t.name()));
        message.append(" r:").append(encode(reason)).append(":").append(threads.indexOf(current));
        if (hitKind != null) {
            message.append(" h:").append(hitKind)
                .append(":").append(encode(hitClass))
                .append(":").append(encode(hitMember))
                .append(":").append(encode(hitSignature))
                .append(":").append(encode(hitOld))
                .append(":").append(encode(hitNew));
        }
        for (StackFrame frame : stack) {
            Location loc = frame.location();
            message.append(" f:").append(encode(loc.declaringType().name())).append(":")
                .append(encode(loc.method().name())).append(":").append(loc.lineNumber());
        }
        StackFrame frame = stack.get(index);
        try {
            if (frame.location().method().isNative()) {
                System.out.println(message);
                return;
            }
            ObjectReference self = frame.thisObject();
            if (self != null)
                message.append(variable("this", self, null, null, self.referenceType().name(), null));
            try {
                List<LocalVariable> vars = frame.visibleVariables();
                var data = frame.getValues(vars.subList(0, Math.min(vars.size(), 100)));
                for (LocalVariable local : vars.subList(0, data.size())) {
                    String type = local.typeName();
                    String target = isEditableType(type) ? "local:" + local.name() : null;
                    message.append(variable(local.name(), data.get(local), null, null, type, target));
                }
            } catch (AbsentInformationException ignored) {
                int n = 0;
                List<String> argumentTypes = frame.location().method().argumentTypeNames();
                for (Value value : frame.getArgumentValues()) {
                    String type = n < argumentTypes.size() ? argumentTypes.get(n) : null;
                    message.append(variable("arg" + n++, value, null, null, type, null));
                }
            }
        } catch (NativeMethodException | InvalidStackFrameException | InternalException ignored) {}
        System.out.println(message);
    }
}

// Parse Java syntax only. No user code is compiled or executed during inspection.
class ReadExpression {
    private final StackFrame frame;
    ReadExpression(StackFrame frame) { this.frame = frame; }

    boolean condition(String expression) throws Exception { return bool(evaluate(expression)); }

    Object evaluate(String expression) throws Exception {
        String source = "class Query { Object read() { return (" + expression + "); } }";
        JavaFileObject file = new SimpleJavaFileObject(java.net.URI.create("string:///Query.java"), JavaFileObject.Kind.SOURCE) {
            public CharSequence getCharContent(boolean ignoreErrors) { return source; }
        };
        var compiler = ToolProvider.getSystemJavaCompiler();
        var errors = new DiagnosticCollector<JavaFileObject>();
        try (var manager = compiler.getStandardFileManager(errors, Locale.ROOT, StandardCharsets.UTF_8)) {
            var task = (JavacTask)compiler.getTask(null, manager, errors, List.of("-proc:none"), null, List.of(file));
            var unit = task.parse().iterator().next();
            if (!errors.getDiagnostics().isEmpty())
                throw new IllegalArgumentException(errors.getDiagnostics().get(0).getMessage(Locale.ROOT));
            var cls = (ClassTree)unit.getTypeDecls().get(0);
            var statements = ((MethodTree)cls.getMembers().get(0)).getBody().getStatements();
            if (statements.size() != 1 || cls.getMembers().size() != 1 || unit.getTypeDecls().size() != 1)
                throw new IllegalArgumentException("Expected one expression");
            return read(((ReturnTree)statements.get(0)).getExpression());
        }
    }

    private Object identifier(String name) throws Exception {
        if (name.equals("this")) {
            if (frame.thisObject() == null) throw new IllegalArgumentException("No this in static context");
            return frame.thisObject();
        }
        try {
            LocalVariable local = frame.visibleVariableByName(name);
            if (local != null) return frame.getValue(local);
        } catch (AbsentInformationException ignored) {
            if (name.matches("arg[0-9]+")) return frame.getArgumentValues().get(Integer.parseInt(name.substring(3)));
        }
        if (frame.thisObject() != null) return field(frame.thisObject(), name);
        ReferenceType type = frame.location().declaringType();
        Field f = type.fieldByName(name);
        if (f != null && f.isStatic()) return type.getValue(f);
        throw new IllegalArgumentException("Unknown variable: " + name);
    }

    private Object field(Object base, String name) {
        if (base instanceof ArrayReference && name.equals("length")) return ((ArrayReference)base).length();
        if (base instanceof ObjectReference) {
            ObjectReference object = (ObjectReference)base;
            Field f = object.referenceType().fieldByName(name);
            if (f != null) return object.getValue(f);
        }
        throw new IllegalArgumentException((base == null ? "Null reference: " : "Unknown field: ") + name);
    }

    private Object read(ExpressionTree node) throws Exception {
        if (node instanceof LiteralTree) return ((LiteralTree)node).getValue();
        if (node instanceof IdentifierTree) return identifier(node.toString());
        if (node instanceof ParenthesizedTree) return read(((ParenthesizedTree)node).getExpression());
        if (node instanceof MemberSelectTree) {
            MemberSelectTree m = (MemberSelectTree)node;
            return field(read(m.getExpression()), m.getIdentifier().toString());
        }
        if (node instanceof ArrayAccessTree) {
            ArrayAccessTree a = (ArrayAccessTree)node;
            Object array = read(a.getExpression());
            Object index = scalar(read(a.getIndex()));
            if (!(array instanceof ArrayReference) || !(index instanceof Integer))
                throw new IllegalArgumentException("Expected array and integer index");
            return ((ArrayReference)array).getValue((int)index);
        }
        if (node instanceof ConditionalExpressionTree) {
            ConditionalExpressionTree test = (ConditionalExpressionTree)node;
            return read(bool(read(test.getCondition())) ? test.getTrueExpression() : test.getFalseExpression());
        }
        if (node instanceof UnaryTree) {
            UnaryTree u = (UnaryTree)node;
            Object arg = read(u.getExpression());
            switch (node.getKind()) {
                case LOGICAL_COMPLEMENT: return !bool(arg);
                case UNARY_PLUS: return number(scalar(arg));
                case UNARY_MINUS: return binary("MULTIPLY", -1, arg);
                default: break;
            }
        }
        if (node instanceof BinaryTree) {
            BinaryTree b = (BinaryTree)node;
            Object left = read(b.getLeftOperand());
            switch (node.getKind()) {
                case CONDITIONAL_AND: return bool(left) && bool(read(b.getRightOperand()));
                case CONDITIONAL_OR: return bool(left) || bool(read(b.getRightOperand()));
                default: return binary(node.getKind().name(), left, read(b.getRightOperand()));
            }
        }
        if (node instanceof MethodInvocationTree) {
            MethodInvocationTree call = (MethodInvocationTree)node;
            if (call.getArguments().isEmpty() && call.getMethodSelect() instanceof MemberSelectTree) {
                MemberSelectTree method = (MemberSelectTree)call.getMethodSelect();
                Object obj = scalar(read(method.getExpression()));
                if (obj instanceof String) {
                    if (method.getIdentifier().contentEquals("length")) return ((String)obj).length();
                    if (method.getIdentifier().contentEquals("isEmpty")) return ((String)obj).isEmpty();
                }
            }
        }
        throw new IllegalArgumentException("Read-only evaluation does not support " + node.getKind());
    }

    private static Object scalar(Object v) {
        if (v instanceof StringReference) return ((StringReference)v).value();
        if (v instanceof BooleanValue) return ((BooleanValue)v).value();
        if (v instanceof CharValue) return ((CharValue)v).value();
        if (v instanceof DoubleValue) return ((DoubleValue)v).value();
        if (v instanceof FloatValue) return ((FloatValue)v).value();
        if (v instanceof LongValue) return ((LongValue)v).value();
        if (v instanceof PrimitiveValue) return ((PrimitiveValue)v).intValue();
        return v;
    }

    private static boolean bool(Object v) {
        Object value = scalar(v);
        if (value instanceof Boolean) return (boolean)value;
        throw new IllegalArgumentException("Expected boolean");
    }

    private static Number number(Object v) {
        if (v instanceof Character) return (int)(char)v;
        if (v instanceof Number) return (Number)v;
        throw new IllegalArgumentException("Expected number");
    }

    private static Object binary(String op, Object left, Object right) {
        Object a = scalar(left), b = scalar(right);
        if (op.equals("PLUS") && (a instanceof String || b instanceof String)) return String.valueOf(a) + b;
        if (op.equals("EQUAL_TO") || op.equals("NOT_EQUAL_TO")) {
            if (left instanceof ObjectReference || right instanceof ObjectReference || a == null || b == null || a instanceof Boolean || b instanceof Boolean)
                return op.equals("EQUAL_TO") == Objects.equals(left instanceof ObjectReference ? left : a, right instanceof ObjectReference ? right : b);
        }
        Number x = number(a), y = number(b);
        boolean wide = x instanceof Long || y instanceof Long;
        boolean dbl = x instanceof Double || y instanceof Double;
        boolean floating = dbl || x instanceof Float || y instanceof Float;
        long i = x.longValue(), j = y.longValue();
        double p = dbl ? x.doubleValue() : x.floatValue(), q = dbl ? y.doubleValue() : y.floatValue();
        switch (op) {
            case "EQUAL_TO": return floating ? p == q : i == j;
            case "NOT_EQUAL_TO": return floating ? p != q : i != j;
            case "LESS_THAN": return floating ? p < q : i < j;
            case "LESS_THAN_EQUAL": return floating ? p <= q : i <= j;
            case "GREATER_THAN": return floating ? p > q : i > j;
            case "GREATER_THAN_EQUAL": return floating ? p >= q : i >= j;
        }
        if (floating) {
            double value;
            switch (op) {
                case "PLUS": value = p + q; break;
                case "MINUS": value = p - q; break;
                case "MULTIPLY": value = p * q; break;
                case "DIVIDE": value = p / q; break;
                case "REMAINDER": value = p % q; break;
                default: throw new IllegalArgumentException("Unsupported operator " + op);
            }
            if (dbl) return value;
            return (float)value;
        }
        long value;
        switch (op) {
            case "PLUS": value = i + j; break;
            case "MINUS": value = i - j; break;
            case "MULTIPLY": value = i * j; break;
            case "DIVIDE": value = i / j; break;
            case "REMAINDER": value = i % j; break;
            case "AND": value = i & j; break;
            case "OR": value = i | j; break;
            case "XOR": value = i ^ j; break;
            default: throw new IllegalArgumentException("Unsupported operator " + op);
        }
        if (wide) return value;
        return (int)value;
    }
}
