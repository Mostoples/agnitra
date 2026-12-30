import 'dotenv/config';
import { app } from './app.js';
import { accruePublicNodePoints } from './services.js';

// Poin harian untuk pemilik node publik.
setInterval(accruePublicNodePoints, 3600_000).unref();

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => console.log(`Agnitra berjalan di http://localhost:${port}`));
