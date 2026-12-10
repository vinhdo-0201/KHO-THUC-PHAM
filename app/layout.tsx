import type { Metadata } from 'next';
export const metadata: Metadata = {
  title: 'Kho thực phẩm · Cửa hàng thực phẩm',
  description: 'Đặt mua thực phẩm trực tuyến và quản trị bán hàng, kho, công nợ trong cùng hệ thống.',
  icons: { icon: '/mark.svg' },
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
