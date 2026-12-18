
// Importamos Pool para administrar las conexiones
// entre Node.js y PostgreSQL.
import pg from 'pg';

// Importamos dotenv para leer las variables del archivo .env.
import dotenv from 'dotenv';

// Cargamos las variables de entorno.
dotenv.config({ path: './.env' });

// Extraemos Pool del paquete pg.
const { Pool } = pg;

// Creamos el grupo de conexiones a PostgreSQL.
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,

  // Neon requiere una conexión SSL.
  ssl: {
    rejectUnauthorized: false
  }
});

// Exportamos la conexión para utilizarla en otros archivos.
export default pool;
