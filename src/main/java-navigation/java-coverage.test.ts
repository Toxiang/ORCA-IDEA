import { mkdir, mkdtemp, realpath, rm, stat, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  checkJavaCoverage,
  collectJavaCoverageReport,
  isJacocoMissingOutput
} from './java-coverage'

const roots: string[] = []

async function tempProject(): Promise<string> {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'orca-java-coverage-')))
  roots.push(root)
  await mkdir(path.join(root, 'src', 'main', 'java', 'com', 'example'), { recursive: true })
  await mkdir(path.join(root, 'src', 'test', 'java', 'com', 'example'), { recursive: true })
  await mkdir(path.join(root, 'target', 'site', 'jacoco'), { recursive: true })
  await writeFile(path.join(root, 'pom.xml'), '<project/>')
  return root
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })))
})

const XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<report name="app"><sessioninfo id="x" start="1" dump="2"/><package name="com/example"><class name="com/example/Calc" sourcefilename="Calc.java"/><sourcefile name="Calc.java"><line nr="5" mi="0" ci="3" mb="0" cb="0"/><line nr="6" mi="2" ci="2" mb="1" cb="1"/><line nr="9" mi="4" ci="0" mb="0" cb="0"/><counter type="LINE" missed="1" covered="2"/></sourcefile><sourcefile name="Missing.java"><line nr="2" mi="1" ci="0" mb="0" cb="0"/></sourcefile></package></report>`

describe('Java JaCoCo coverage collection', () => {
  it('maps report source files to workspace-relative main sources and keeps line/branch counts', async () => {
    const root = await tempProject()
    const main = path.join(root, 'src', 'main', 'java', 'com', 'example', 'Calc.java')
    await writeFile(main, 'class Calc {}\n')
    await writeFile(
      path.join(root, 'src', 'test', 'java', 'com', 'example', 'Calc.java'),
      'class CalcTest {}\n'
    )
    await writeFile(path.join(root, 'target', 'site', 'jacoco', 'jacoco.xml'), XML)
    const source = await stat(main)
    const collected = await collectJavaCoverageReport(root, ['pom.xml'], 0)
    expect(collected.found).toBe(true)
    expect(collected.unmappedFiles).toBe(1)
    const report = collected.report
    expect(report?.runner).toBe('JaCoCo')
    expect(report?.files).toHaveLength(1)
    expect(report?.files[0]).toMatchObject({
      relativePath: 'src/main/java/com/example/Calc.java',
      linesTotal: 3,
      linesCovered: 2,
      branchesTotal: 2,
      branchesCovered: 1,
      sourceMtimeMs: source.mtimeMs,
      sourceSize: source.size
    })
    expect(report?.files[0]?.lines).toEqual([
      { line: 5, coveredInstructions: 3, branchesTotal: 0, branchesCovered: 0 },
      { line: 6, coveredInstructions: 2, branchesTotal: 2, branchesCovered: 1 },
      { line: 9, coveredInstructions: 0, branchesTotal: 0, branchesCovered: 0 }
    ])
    expect(report?.totals).toEqual({
      linesTotal: 3,
      linesCovered: 2,
      branchesTotal: 2,
      branchesCovered: 1
    })
    expect(report?.hasBranches).toBe(true)
  })

  it('ignores reports older than the current run and reports missing reports', async () => {
    const root = await tempProject()
    await writeFile(path.join(root, 'target', 'site', 'jacoco', 'jacoco.xml'), XML)
    const collected = await collectJavaCoverageReport(root, ['pom.xml'], Date.now() + 60_000)
    expect(collected).toEqual({ found: false })
  })

  it('marks coverage stale when a covered source changes or disappears', async () => {
    const root = await tempProject()
    const source = path.join(root, 'src', 'main', 'java', 'com', 'example', 'Calc.java')
    await writeFile(source, 'class Calc {}\n')
    await writeFile(path.join(root, 'target', 'site', 'jacoco', 'jacoco.xml'), XML)
    const report = (await collectJavaCoverageReport(root, ['pom.xml'], 0)).report
    const file = report?.files[0]
    expect(file).toBeDefined()
    const files = [
      {
        relativePath: file!.relativePath,
        mtimeMs: file!.sourceMtimeMs,
        size: file!.sourceSize
      }
    ]
    expect(await checkJavaCoverage(root, files)).toEqual({
      stale: false,
      changed: [],
      missing: []
    })
    await writeFile(source, 'class Calc { int changed; }\n')
    expect(await checkJavaCoverage(root, files)).toEqual({
      stale: true,
      changed: ['src/main/java/com/example/Calc.java'],
      missing: []
    })
    await rm(source)
    const missing = await checkJavaCoverage(root, files)
    expect(missing.stale).toBe(true)
    expect(missing.missing).toEqual(['src/main/java/com/example/Calc.java'])
  })

  it('rejects path traversal in staleness checks', async () => {
    const root = await tempProject()
    const result = await checkJavaCoverage(root, [
      { relativePath: '../outside.java', mtimeMs: 1, size: 1 }
    ])
    expect(result.stale).toBe(true)
    expect(result.missing).toEqual(['../outside.java'])
  })

  it('recognizes missing JaCoCo Maven resolution errors', () => {
    expect(
      isJacocoMissingOutput(
        '[ERROR] Plugin org.jacoco:jacoco-maven-plugin:0.8.10 or one of its dependencies could not be resolved'
      )
    ).toBe(true)
    expect(isJacocoMissingOutput('[ERROR] COMPILATION ERROR : Foo.java')).toBe(false)
  })
})
