declare module "pdf-parse" {
  type PdfParse = (buffer: Buffer) => Promise<{ text: string }>;
  const pdfParse: PdfParse;
  export default pdfParse;
}
