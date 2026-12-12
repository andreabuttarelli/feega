export const metadata = { title: 'Northwind' };

export default function Layout({ children }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui', margin: 0, padding: 48 }}>{children}</body>
    </html>
  );
}
