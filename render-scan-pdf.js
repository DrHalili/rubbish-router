ObjC.import('AppKit');
ObjC.import('PDFKit');

function run([file, output, limit]) {
  const doc = $.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(file));
  if (!doc || doc.locked || !doc.pageCount) throw new Error('The PDF is empty, unreadable, or password-protected.');
  const count = Math.min(doc.pageCount, Number(limit));
  for (let index = 0; index < count; index++) {
    const page = doc.pageAtIndex(index);
    const thumbnail = page.thumbnailOfSizeForBox($.NSMakeSize(2600, 2600), 1);
    const bitmap = $.NSBitmapImageRep.imageRepWithData(thumbnail.TIFFRepresentation);
    const bytes = bitmap.representationUsingTypeProperties($.NSBitmapImageFileTypeJPEG, $({ NSImageCompressionFactor: 0.94 }));
    if (!bytes.writeToFileAtomically(`${output}/page-${index + 1}.jpg`, true)) {
      throw new Error('Could not render the PDF page.');
    }
  }
  return String(doc.pageCount);
}
