import './globals.css';

export const metadata = {
  title: 'NestoHost • Hotel AI Concierge Demo',
  description: 'Έξυπνος βοηθός κρατήσεων και εξυπηρέτησης επισκεπτών για ξενοδοχεία με τεχνητή νοημοσύνη και live δεδομένα PostgreSQL.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="el">
      <body className="bg-dark-bg text-text-primary antialiased">
        {children}
      </body>
    </html>
  );
}
