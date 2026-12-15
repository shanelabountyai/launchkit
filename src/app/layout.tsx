// public: the root shell; renders no data
import './launch.css';

export const metadata = { title: 'launchkit' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
