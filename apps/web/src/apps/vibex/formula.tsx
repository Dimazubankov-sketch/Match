import katex from "katex"
import "katex/dist/katex.min.css"
export default function Formula({ text }: { text: string }) {
  const html = katex.renderToString(text, {
    throwOnError: false,
    displayMode: true,
    trust: false,
    maxSize: 20,
    maxExpand: 500,
  })
  return <div className="overflow-auto" dangerouslySetInnerHTML={{ __html: html }} />
}
