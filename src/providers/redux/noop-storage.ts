export default function createNoopStorage() {
  return {
    getItem(): Promise<string | null> {
      return Promise.resolve(null)
    },
    setItem(_key: string, value: string): Promise<string> {
      void _key
      return Promise.resolve(value)
    },
    removeItem(): Promise<void> {
      return Promise.resolve()
    },
  }
}
