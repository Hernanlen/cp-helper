// Función de Vercel: toda la API de Express corre como una sola función.
// vercel.json redirige /api/* aquí; Express ve la ruta original y la resuelve.
export { default } from '../server/src/app.js';
