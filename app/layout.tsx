import type { Metadata } from 'next';
export const viewport = { themeColor: '#ffd183' };
export const metadata: Metadata = {
  title: 'Kho thực phẩm Vinh Đỗ | Cửa hàng thực phẩm tươi vinhdo0201',
  description: 'Mua thịt tươi, thịt hộp, hải sản, rau củ và trái cây tại Kho thực phẩm Vinh Đỗ (vinhdo0201). Xem quy cách, giá bán và đặt hàng trực tuyến.',
  icons: { icon: '/mark.svg' },
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
