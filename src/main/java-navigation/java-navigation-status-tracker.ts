import type { JavaNavigationStatus } from '../../shared/java-navigation/java-navigation-contract'

type SettledWaiter = {
  requestId?: string
  resolve: (status: JavaNavigationStatus) => void
}

export class JavaNavigationStatusTracker {
  private status: JavaNavigationStatus
  private waiters: SettledWaiter[] = []

  constructor(projectRoot: string) {
    this.status = { state: 'idle', reason: 'not-started', projectRoot }
  }

  snapshot(): JavaNavigationStatus {
    return { ...this.status }
  }

  set(status: JavaNavigationStatus): JavaNavigationStatus {
    this.status = status
    if (
      status.state === 'ready' ||
      status.state === 'unavailable' ||
      status.state === 'disabled' ||
      status.state === 'idle'
    ) {
      const waiters = this.waiters
      this.waiters = []
      for (const waiter of waiters) {
        waiter.resolve({ ...status })
      }
    }
    return { ...this.status }
  }

  cancel(requestId: string): void {
    this.waiters = this.waiters.filter((waiter) => {
      if (waiter.requestId !== requestId) {
        return true
      }
      waiter.resolve(this.snapshot())
      return false
    })
  }

  waitForSettled(timeoutMs: number, requestId?: string): Promise<JavaNavigationStatus> {
    if (this.status.state !== 'starting' && this.status.state !== 'importing') {
      return Promise.resolve(this.snapshot())
    }
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.waiters = this.waiters.filter((waiter) => waiter !== entry)
        resolve(this.snapshot())
      }, timeoutMs)
      const entry: SettledWaiter = {
        requestId,
        resolve: (status) => {
          clearTimeout(timer)
          resolve(status)
        }
      }
      this.waiters.push(entry)
    })
  }
}
