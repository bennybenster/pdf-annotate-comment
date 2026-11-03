# pdf-annotate-comment
This is a small online tool to allow users to read, annotate, and comment on PDF files. It was made with the support of Claude.AI

Files are stored in the browser; no information is shared with anyone.

The page is hosted on [GitHub Pages](https://bennybenster.github.io/pdf-annotate-comment/) and [Cloudflare Pages](https://small-pdf.pages.dev/)

## Third-party software

The built site ships the following open-source components. Their licence texts are copied into `vendor/licenses/` on every build.

| Component | What it does here | Licence |
| --- | --- | --- |
| [EmbedPDF](https://github.com/embedpdf/embed-pdf-viewer) `@embedpdf/*` 2.15.1 | The viewer, toolbar and annotation tools | MIT, as declared by these package versions (Copyright CloudPDF, Ji Chang). Later upstream releases are Apache-2.0. |
| [PDFium](https://pdfium.googlesource.com/pdfium/), compiled to WebAssembly in `@embedpdf/pdfium` | Reads, renders and saves PDFs | BSD-3-Clause style (PDFium Authors) |
| [Noto fonts](https://notofonts.github.io/) in `@embedpdf/fonts-*` | Stand-in fonts for PDFs that don't embed their own | SIL Open Font License 1.1 |

EmbedPDF's hosted product, CloudPDF server, is under a different licence (FCL). This project does not use it.

"EmbedPDF" is a trademark of CloudPDF LTD. This project is not affiliated with or endorsed by it.
