# viko-prelegal

A web application with a Python backend and a Next.js frontend.

> **Status:** prototype. The frontend creates a Mutual NDA; there is no backend yet.

## Planned stack

- **Backend:** Python, [FastAPI](https://fastapi.tiangolo.com/)
- **Frontend:** [Next.js](https://nextjs.org/)

## Getting started

```bash
git clone git@github.com:mikelimassol/viko-prelegal.git
cd viko-prelegal
```

Run the frontend:

```bash
cd frontend
npm install
npm run dev
```

Then open <http://localhost:3000>. Fill in the form, and the Mutual NDA updates as you
type; **Download PDF** saves the completed document. Answers stay in the browser.

| Command | Purpose |
| --- | --- |
| `npm test` | Run the tests |
| `npm run lint` | Run ESLint |
| `npm run build` | Build for production |

The NDA wording is read from [`templates/`](templates) when the app is built, so build
from a full checkout of this repository.

## License

Released under the [MIT License](LICENSE).

The agreements in `templates/` are by Common Paper under CC BY 4.0, and the fonts in
`frontend/public/fonts/` are under the SIL Open Font License.
