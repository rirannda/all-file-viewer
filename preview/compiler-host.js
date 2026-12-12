// The upstream wasm-bindgen glue constructs the dummy filesystem callbacks with
// new Function(). Resolve just the five constant callbacks used by version 0.7.0
// so the app never needs permission to evaluate JavaScript strings.
export function Function(...args) {
  if (args.length === 2 && args[0] === 'path' && args[1] === 'return path') return path => path
  if (args.length === 1) {
    switch (args[0]) {
      case 'return this': return () => globalThis
      case 'return 0': return () => 0
      case 'return true': return () => true
      case "throw new Error('Dummy AccessModel, please initialize compiler with withAccessModel()')":
      case "throw new Error('Dummy Registry, please initialize compiler with withPackageRegistry()')":
        return () => { throw new Error('External resources are unavailable') }
    }
  }
  throw new Error('Unknown compiler callback')
}
