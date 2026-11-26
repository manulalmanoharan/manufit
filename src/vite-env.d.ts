/// <reference types="vite/client" />

declare module '*.html?url' {
  const url: string
  export default url
}
