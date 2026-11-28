import "./theme-product.css";
import { AppExperience } from "@/components/AppExperience";
import SiteChrome from "@/components/SiteChrome";

export const metadata = {
  title: "PyLearning | Python Tutorial",
  description: "เรียน Python แบบเป็นขั้นตอน พร้อมบทเรียน แบบฝึกหัด และพื้นที่ฝึกเขียนโค้ด",
};

export default function RootLayout({ children }) {
  return (
    <html lang="th">
      <body className="siteBg" data-bg-theme="learning" suppressHydrationWarning>
        <AppExperience>
          <SiteChrome>{children}</SiteChrome>
        </AppExperience>
      </body>
    </html>
  );
}
