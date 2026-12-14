// Jedno zdanie pod tytułem strony: co tu jest i co zrobić. Ten sam wygląd na wszystkich stronach (.page-lead w nexus.css).
export default function PageLead({ children }: { children: React.ReactNode }) {
  return <p className="page-lead">{children}</p>;
}
