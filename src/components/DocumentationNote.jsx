/** Render structured reference notes without interpreting project-supplied HTML. */
export default function DocumentationNote({ note }) {
  if (!note) return null;
  if (typeof note === 'string') return <p className="docs-callout">{note}</p>;
  return (
    <div className="docs-callout docs-reference-notes">
      {note.map((section) => (
        <section key={section.title}>
          <h3>{section.title}</h3>
          <ul>
            {section.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
