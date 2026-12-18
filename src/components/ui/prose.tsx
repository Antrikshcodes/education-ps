import ReactMarkdown from "react-markdown";

export function Prose({ text }: { text: string }) {
  return (
    <div className="space-y-3 leading-7 text-foreground/85 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:whitespace-pre-wrap [&_pre]:rounded-lg [&_pre]:bg-muted [&_pre]:p-4 [&_ul]:list-disc [&_ul]:pl-5">
      <ReactMarkdown
        skipHtml
        unwrapDisallowed
        allowedElements={["p", "em", "strong", "code", "pre", "ol", "ul", "li", "br"]}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
