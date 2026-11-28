// ค่าเริ่มต้นของรายชื่อบท (ชื่อบท ไอคอน จุดประสงค์)
// ข้อมูลจริงอยู่ใน Firestore collection "chapters" แก้ได้ที่หน้า /admin/content
// ไฟล์นี้ใช้เป็นค่าตั้งต้นตอน migrate และเป็น fallback ระหว่างโหลด / ก่อน migrate เท่านั้น
export const chapterMeta = [
  {
    "id": 1,
    "icon": "🐍",
    "title": "Python Basics & I/O",
    "description": "พื้นฐาน Python การแสดงผล รับข้อมูล และอ่านโค้ดเบื้องต้น",
    "objectives": [
      "ใช้ print() และ input() ได้",
      "อ่านลำดับการทำงานของโค้ดสั้น ๆ ได้",
      "ใช้ String, comment และ f-string เบื้องต้นได้"
    ]
  },
  {
    "id": 2,
    "icon": "📦",
    "title": "Variables, Types & Operators",
    "description": "ตัวแปร ชนิดข้อมูล การแปลงชนิด และตัวดำเนินการ",
    "objectives": [
      "สร้างและอัปเดตตัวแปรได้",
      "เลือกและแปลงชนิดข้อมูลได้",
      "คำนวณนิพจน์และลำดับ operator ได้"
    ]
  },
  {
    "id": 3,
    "icon": "🔀",
    "title": "Conditions & Boolean Logic",
    "description": "if / elif / else และตรรกะ Boolean สำหรับการตัดสินใจ",
    "objectives": [
      "เขียนเงื่อนไขเปรียบเทียบได้",
      "ใช้ and / or / not ได้",
      "วิเคราะห์ทางเลือกของโปรแกรมได้"
    ]
  },
  {
    "id": 4,
    "icon": "🔁",
    "title": "Loops & Data Structures",
    "description": "for / while และโครงสร้างข้อมูล list, tuple, dictionary, set",
    "objectives": [
      "ใช้ range(), for, while, break และ continue ได้",
      "เลือกใช้ list, tuple, dictionary และ set ได้",
      "เข้าถึงและจัดการข้อมูลใน list/dict ได้"
    ]
  },
  {
    "id": 5,
    "icon": "🧩",
    "title": "Functions & Scope",
    "description": "ฟังก์ชัน พารามิเตอร์ return และขอบเขตตัวแปร local/global",
    "objectives": [
      "ประกาศและเรียกฟังก์ชันได้",
      "ใช้ parameter, argument และ return ได้",
      "อธิบาย local/global scope และหลีกเลี่ยงการแก้ global โดยไม่จำเป็นได้"
    ]
  },
  {
    "id": 6,
    "icon": "🧠",
    "title": "Problem Solving & Mini Algorithms",
    "description": "รวมความรู้เพื่อแก้โจทย์ วิเคราะห์โค้ด และสร้างอัลกอริทึมง่าย ๆ",
    "objectives": [
      "ใช้ accumulator, counter และ search ได้",
      "ตรวจ edge case และ logic error ได้",
      "ออกแบบขั้นตอนแก้ปัญหาเป็นระบบได้"
    ]
  }
];

// เนื้อหาบทเรียน (title, summary, keyPoints, examples, tip) ย้ายไปเก็บใน Firestore collection lessonBank แล้ว
// ข้อมูลตั้งต้นสำหรับ seed อยู่ที่ scripts/seed-data/lessons.json
