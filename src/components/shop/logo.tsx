import Image from "next/image";

/** Rasm yuklangan bo'lsa rasm, bo'lmasa do'kon nomi */
export const Logo = ({ text, image }: { text: string; image: string | null }) =>
  image ? <Image className="logo-image" src={image} alt={text} width={320} height={96} priority unoptimized /> : text;
