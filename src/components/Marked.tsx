import { splitByKeywords } from "../lib/text";

/** Text with job keywords drawn as highlighter marks. */
export default function Marked({ text, keywords }: { text: string; keywords: string[] }) {
  return (
    <>
      {splitByKeywords(text, keywords).map((p, i) => (p.hit ? <mark key={i}>{p.text}</mark> : <span key={i}>{p.text}</span>))}
    </>
  );
}
