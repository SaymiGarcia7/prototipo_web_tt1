
// Importamos Express para crear nuestra API REST.
import express from 'express';

// Importamos CORS para permitir la comunicación
// entre el frontend y el backend.
import cors from 'cors';

// Importamos la conexión con nuestra base de datos Neon.
import pool from './config/database.js';


 // Importamos Multer para recibir archivos CSV y JSON
 // enviados desde nuestra página React.
 import multer from 'multer';

 // Importamos el analizador de CSV para convertir
 // los archivos en registros que podamos validar.
 import { parse } from 'csv-parse/sync';


 



// Importamos las cuatro funciones de detección de alertas.
import {
  detectarCambioBrusco,
  detectarLecturasRepetitivas,
  detectarAusenciaMediciones,
  detectarVariacionSignificativa
} from './alertas.js';



// Creamos la aplicación del servidor.
const app = express();

// Utilizamos el puerto asignado por Render.
// Si trabajamos localmente, utilizamos el puerto 3000.
const PORT = process.env.PORT || 3000;

// Habilitamos las solicitudes desde otros puertos.
app.use(cors());

// Permitimos recibir información en formato JSON.
app.use(express.json());



 // Configuramos Multer para recibir archivos en memoria.
 // El archivo no se guardará físicamente en el servidor.
 const upload = multer({
   storage: multer.memoryStorage(),

   // Limitamos cada archivo a un máximo de 2 MB.
   limits: {
     fileSize: 2 * 1024 * 1024
   }
 });
 

// Creamos mediciones de prueba.



// Ruta para comprobar el funcionamiento de la API.
app.get('/api/health', (req, res) => {
  res.json({
    estado: 'correcto',
    mensaje: 'API funcionando correctamente'
  });
});


 // Ruta para comprobar la conexión con Neon.
app.get('/api/db-test', async (req, res) => {
  try {
    // Consultamos la fecha del servidor y el nombre de la base de datos.
    const resultado = await pool.query(
      'SELECT NOW() AS fecha_hora, current_database() AS base_datos'
    );

    // Enviamos el resultado al navegador.
    res.json({
      estado: 'correcto',
      mensaje: 'Conexión con Neon establecida',
      datos: resultado.rows[0]
    });

  } catch (error) {
    // Mostramos el error en la terminal.
    console.error('Error de conexión con Neon:', error);

    res.status(500).json({
      estado: 'error',
      mensaje: 'No se pudo conectar con Neon'
    });
  }
});


// Consultamos los parámetros registrados en PostgreSQL.
app.get('/api/parametros', async (req, res) => {
  try {

    // Recuperamos el catálogo completo de parámetros.
    const resultado = await pool.query(`
      SELECT
        id,
        nombre,
        unidad,
        descripcion
      FROM parametros
      ORDER BY id ASC
    `);

    // Enviamos los parámetros a React.
    return res.json(resultado.rows);

  } catch (error) {

    // Registramos cualquier error de consulta.
    console.error('Error al consultar parámetros:', error);

    return res.status(500).json({
      estado: 'error',
      mensaje: 'No se pudieron consultar los parámetros'
    });
  }
});

// Ruta para consultar las mediciones.

// Ruta para consultar las mediciones almacenadas en Neon.
app.get('/api/mediciones', async (req, res) => {
  try {
    // Consultamos las mediciones y relacionamos sus tablas.
    const resultado = await pool.query(`
      SELECT
        m.id,
        m.id_fuente AS "idFuente",
        m.id_parametro AS "idParametro",
        p.nombre AS parametro,
        m.valor,
        p.unidad,

      
COALESCE(m.latitud, f.latitud) AS latitud,
COALESCE(m.longitud, f.longitud) AS longitud,

        m.fecha_hora AS "fechaHora",
        m.origen,
        f.nombre
      FROM mediciones m
      INNER JOIN fuentes f
        ON m.id_fuente = f.id
      INNER JOIN parametros p
        ON m.id_parametro = p.id
     ORDER BY m.fecha_hora DESC, m.id DESC
    `);

    // Enviamos los registros al frontend.
    res.json(resultado.rows);

  } catch (error) {
    console.error('Error al consultar mediciones:', error);

    res.status(500).json({
      estado: 'error',
      mensaje: 'No se pudieron consultar las mediciones'
    });
  }
});


/*
 * BLOQUE 3: RECEPCIÓN Y VALIDACIÓN DE MEDICIONES
 *
 * Esta ruta recibe una medición en formato JSON,
 * revisa sus campos y la almacena en PostgreSQL
 * únicamente cuando cumple las reglas definidas.
 */

app.post('/api/mediciones', async (req, res) => {
  try {
    // Extraemos los datos enviados por el dispositivo o cliente.
    const {
      idFuente,
      idParametro,
      idArchivo,
      valor,
      unidad,
      latitud,
      longitud,
      fechaHora,
      observaciones,
       origen
    } = req.body ?? {};

    // Verificamos que los campos obligatorios estén presentes.
    if (
      idFuente == null ||
      idParametro == null ||
      valor == null ||
      unidad == null ||
      latitud == null ||
      longitud == null ||
      fechaHora == null
    ) {
      return res.status(400).json({
        estado: 'error',
        mensaje: 'Faltan campos obligatorios'
      });
    }

    // Verificamos que los identificadores sean enteros positivos.
    if (
      !Number.isInteger(idFuente) || idFuente <= 0 ||
      !Number.isInteger(idParametro) || idParametro <= 0
    ) {
      return res.status(400).json({
        estado: 'error',
        mensaje: 'Los identificadores deben ser enteros positivos'
      });
    }

    // Verificamos que el valor y las coordenadas sean numéricos.
    if (
      typeof valor !== 'number' || !Number.isFinite(valor) ||
      typeof latitud !== 'number' || !Number.isFinite(latitud) ||
      typeof longitud !== 'number' || !Number.isFinite(longitud)
    ) {
      return res.status(400).json({
        estado: 'error',
        mensaje: 'El valor y las coordenadas deben ser números válidos'
      });
    }

    // Comprobamos los rangos geográficos.
    if (
      latitud < -90 || latitud > 90 ||
      longitud < -180 || longitud > 180
    ) {
      return res.status(400).json({
        estado: 'error',
        mensaje: 'Las coordenadas están fuera del rango permitido'
      });
    }

    // Verificamos la unidad como texto.
    if (typeof unidad !== 'string' || unidad.trim() === '') {
      return res.status(400).json({
        estado: 'error',
        mensaje: 'La unidad debe ser un texto válido'
      });
    }

    // Validamos que la fecha sea una cadena ISO 8601 en UTC.
    if (
      typeof fechaHora !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(fechaHora) ||
      !Number.isFinite(Date.parse(fechaHora))
    ) {
      return res.status(400).json({
        estado: 'error',
        mensaje: 'La fecha debe tener formato ISO 8601 en UTC'
      });
    }

    // Validamos los campos opcionales del contrato de datos.
    if (
      (idArchivo != null &&
        (!Number.isInteger(idArchivo) || idArchivo <= 0)) ||
      (observaciones != null &&
        typeof observaciones !== 'string')
    ) {
      return res.status(400).json({
        estado: 'error',
        mensaje: 'Los campos opcionales contienen datos inválidos'
      });
    }

    // Consultamos la fuente y el parámetro registrados en Neon.
    const catalogos = await pool.query(
      `SELECT
         f.id AS "idFuente",
         f.latitud,
         f.longitud,
         p.id AS "idParametro",
         p.nombre AS parametro,
         p.unidad
       FROM fuentes f
       CROSS JOIN parametros p
       WHERE f.id = $1
         AND p.id = $2
         AND f.activo = TRUE`,
      [idFuente, idParametro]
    );

    // Rechazamos las fuentes o parámetros no registrados.
    if (catalogos.rows.length === 0) {
      return res.status(400).json({
        estado: 'error',
        mensaje: 'La fuente o el parámetro no existen o no están activos'
      });
    }

    // Recuperamos los datos oficiales de los catálogos.
    const catalogo = catalogos.rows[0];

    // Comprobamos que la unidad corresponda al parámetro.
    if (unidad !== catalogo.unidad) {
      return res.status(400).json({
        estado: 'error',
        mensaje: 'La unidad no corresponde al parámetro registrado'
      });
    }


    // Conservamos las coordenadas originales de Punto A y Punto B.
// Registro manual no tiene coordenadas fijas, por lo que permite
// seleccionar cualquier ubicación válida en el mapa.
if (
  catalogo.latitud != null &&
  catalogo.longitud != null &&
  (
    Math.abs(latitud - Number(catalogo.latitud)) > 0.000001 ||
    Math.abs(longitud - Number(catalogo.longitud)) > 0.000001
  )
) {
  return res.status(400).json({
    estado: 'error',
    mensaje: 'Las coordenadas no corresponden a la fuente registrada'
  });
}


    // Los rangos técnicos corresponden al diseño de TT1.
    const rangos = {
      'temperatura': [0, 40],
      'ph': [0, 14],
      'turbidez': [0, 1000],
      'conductividad': [0, 15000],
      'tds': [0, 1000]
    };

    // Normalizamos el nombre para identificar el rango.
    const nombreParametro = catalogo.parametro
      .trim()
      .toLowerCase();

    // Obtenemos el intervalo técnico correspondiente.
    const rango = rangos[nombreParametro];

    // Rechazamos parámetros sin una regla definida.
    if (!rango) {
      return res.status(400).json({
        estado: 'error',
        mensaje: 'El parámetro no tiene un rango de validación configurado'
      });
    }

    // Verificamos que la medición esté dentro de su rango.
    if (valor < rango[0] || valor > rango[1]) {
      return res.status(400).json({
        estado: 'error',
        mensaje: 'El valor está fuera del rango técnico permitido'
      });
    }

   

    
    // Si la medición proviene de un archivo,
    // verificamos que ese archivo exista en Neon.
    if (idArchivo != null) {
      const archivo = await pool.query(
        'SELECT id FROM archivos_importados WHERE id = $1',
        [idArchivo]
      );

      // Rechazamos referencias a archivos inexistentes.
      if (archivo.rows.length === 0) {
        return res.status(400).json({
          estado: 'error',
          mensaje: 'El archivo indicado no existe'
        });
      }
    }

    // La base de datos todavía no tiene una columna
    // para guardar las observaciones.
    if (observaciones != null) {
      return res.status(400).json({
        estado: 'error',
        mensaje: 'Las observaciones aún no están habilitadas'
      });
    }



    // Consultamos las tres mediciones anteriores
    // de la misma fuente y del mismo parámetro.
    

const consultaAnteriores = await pool.query(
  `SELECT
      m.valor,
      m.fecha_hora
   FROM mediciones m

   LEFT JOIN fuentes f
     ON m.id_fuente = f.id

   WHERE m.id_parametro = $1
     AND m.fecha_hora < $2

     -- Recuperamos las coordenadas individuales
     -- o las coordenadas originales de la fuente.
     AND COALESCE(m.latitud, f.latitud) IS NOT NULL
     AND COALESCE(m.longitud, f.longitud) IS NOT NULL

     -- Permitimos una diferencia geográfica aproximada
     -- de 100 metros respecto al punto seleccionado.
     AND ABS(COALESCE(m.latitud, f.latitud) - $3::numeric) <= 0.001
     AND ABS(COALESCE(m.longitud, f.longitud) - $4::numeric) <= 0.001

   ORDER BY m.fecha_hora DESC, m.id DESC
   LIMIT 3`,
  [
    idParametro,
    fechaHora,
    latitud,
    longitud
  ]
);


    // Recuperamos los valores de las mediciones anteriores.
    const valoresAnteriores = consultaAnteriores.rows.map(
      fila => Number(fila.valor)
    );

    // Variables para almacenar los resultados del análisis.
    let analisisCambio = null;
    let analisisRepetitivas = null;

    // Primera regla: detección de cambios bruscos.
    if (consultaAnteriores.rows.length > 0) {

      const valorAnterior = valoresAnteriores[0];

      analisisCambio = detectarCambioBrusco(
        catalogo.parametro,
        valorAnterior,
        valor
      );
    }

    // Segunda regla: detección de lecturas repetitivas.
    analisisRepetitivas = detectarLecturasRepetitivas(
      valoresAnteriores,
      valor
    );



    /*
     * CUARTA REGLA: VARIACIONES SIGNIFICATIVAS.
     *
     * Configuramos la cantidad de mediciones históricas
     * y el umbral de variación para cada parámetro.
     *
     * Los valores son provisionales para las pruebas.
     */
    const configuracionVariacion = {
      ph: { ventana: 5, umbral: 1 },
      temperatura: { ventana: 5, umbral: 3 },
      turbidez: { ventana: 5, umbral: 10 },
      conductividad: { ventana: 5, umbral: 250 },
      tds: { ventana: 5, umbral: 50 }
    };


// Recuperamos su configuración.
const configuracionActual =
  configuracionVariacion[nombreParametro];

    // Inicializamos el resultado del análisis.
    let analisisVariacion = null;

    // Solo analizamos si existe una configuración.
    if (configuracionActual) {

      // Consultamos las cinco mediciones históricas
      // más recientes de la misma fuente y parámetro.
      

const consultaHistorica = await pool.query(
  `SELECT m.valor
   FROM mediciones m

   LEFT JOIN fuentes f
     ON m.id_fuente = f.id

   WHERE m.id_parametro = $1
     AND m.fecha_hora < $2

     AND COALESCE(m.latitud, f.latitud) IS NOT NULL
     AND COALESCE(m.longitud, f.longitud) IS NOT NULL

     AND ABS(COALESCE(m.latitud, f.latitud) - $3::numeric) <= 0.001
     AND ABS(COALESCE(m.longitud, f.longitud) - $4::numeric) <= 0.001

   ORDER BY m.fecha_hora DESC, m.id DESC
   LIMIT $5`,
  [
    idParametro,
    fechaHora,
    latitud,
    longitud,
    configuracionActual.ventana
  ]
);



      // Recuperamos los valores históricos.
      const valoresHistoricos = consultaHistorica.rows.map(
        fila => Number(fila.valor)
      );

      // Ejecutamos la cuarta regla.
      analisisVariacion = detectarVariacionSignificativa(
        valoresHistoricos,
        valor,
        configuracionActual.ventana,
        configuracionActual.umbral
      );
    }



   
    // Guardamos la medición en PostgreSQL.
    // id_archivo puede ser NULL cuando la medición
    // proviene del ESP32 o de una solicitud directa.
    // Guardamos la medición junto con sus coordenadas individuales.
const resultado = await pool.query(
  `INSERT INTO mediciones
     (id_fuente, id_parametro, valor, fecha_hora, origen,
      id_archivo, latitud, longitud)
   VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
   RETURNING id`,
  [
    idFuente,
    idParametro,
    valor,
    fechaHora,
   origen || 'API',
    idArchivo,
    latitud,
    longitud
  ]
);


   
// Cerramos las alertas de ausencia cuando vuelve
// a recibirse una medición de la misma fuente.
await pool.query(
  `UPDATE alertas
   SET estado = 'Finalizada',
       fecha_fin = CURRENT_TIMESTAMP
   WHERE id_fuente = $1
     AND tipo = 'ausencia_mediciones'
     AND estado = 'Activa'
     AND fecha_fin IS NULL`,
  [idFuente]
);



    // BLOQUE 4: Revisamos si se detectó un cambio brusco.
    if (analisisCambio?.detectado === true) {

      // Comprobamos si ya existe una alerta activa
      // de este tipo para la misma fuente y parámetro.
     
const alertaExistente = await pool.query(
  `SELECT a.id
   FROM alertas a
   LEFT JOIN mediciones m
     ON a.id_medicion = m.id
   INNER JOIN fuentes f
     ON a.id_fuente = f.id
   WHERE a.id_fuente = $1
     AND a.id_parametro = $2
     AND a.tipo = 'cambio_brusco'
     AND a.estado = 'Activa'
     AND ABS(COALESCE(m.latitud, f.latitud) - $3::numeric) <= 0.000001
     AND ABS(COALESCE(m.longitud, f.longitud) - $4::numeric) <= 0.000001
   LIMIT 1`,
  [idFuente, idParametro, latitud, longitud]
);


      // Solo creamos una nueva alerta si no existe otra activa.
      if (alertaExistente.rows.length === 0) {

        // Generamos un mensaje con los valores comparados.
        const mensaje =
          `Se detectó un cambio brusco en ${catalogo.parametro}. ` +
          `Diferencia: ${analisisCambio.diferencia.toFixed(2)}. ` +
          `Umbral de prueba: ${analisisCambio.umbral}.`;

        // Guardamos la alerta relacionada con la nueva medición.
        await pool.query(
          `INSERT INTO alertas
             (id_fuente, id_parametro, id_medicion,
              tipo, mensaje, recomendacion, estado)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            idFuente,
            idParametro,
            resultado.rows[0].id,
            'cambio_brusco',
            mensaje,
            'Verificar la medición y revisar los registros recientes.',
            'Activa'
          ]
        );

      }
    }




// SEGUNDA REGLA: Guardamos la alerta de lecturas repetitivas.
if (analisisRepetitivas?.detectado === true) {

  // Comprobamos si existe una alerta activa
  // para la misma fuente, parámetro y ubicación.
  const alertaExistente = await pool.query(
    `SELECT a.id
     FROM alertas a
     LEFT JOIN mediciones m
       ON a.id_medicion = m.id
     INNER JOIN fuentes f
       ON a.id_fuente = f.id
     WHERE a.id_fuente = $1
       AND a.id_parametro = $2
       AND a.tipo = 'lecturas_repetitivas'
       AND a.estado = 'Activa'
       AND ABS(COALESCE(m.latitud, f.latitud) - $3::numeric) <= 0.000001
       AND ABS(COALESCE(m.longitud, f.longitud) - $4::numeric) <= 0.000001
     LIMIT 1`,
    [idFuente, idParametro, latitud, longitud]
  );

  // Evitamos generar alertas duplicadas.
  if (alertaExistente.rows.length === 0) {

    const mensaje =
      `Se detectaron ${analisisRepetitivas.cantidad} ` +
      `lecturas consecutivas con el mismo valor de ` +
      `${catalogo.parametro}: ${analisisRepetitivas.valor}.`;

    // Guardamos la alerta en PostgreSQL.
    await pool.query(
      `INSERT INTO alertas
         (id_fuente, id_parametro, id_medicion,
          tipo, mensaje, recomendacion, estado)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        idFuente,
        idParametro,
        resultado.rows[0].id,
        'lecturas_repetitivas',
        mensaje,
        'Verificar el funcionamiento del sensor y revisar las mediciones.',
        'Activa'
      ]
    );
  }
}



    /*
     * CUARTA REGLA: Guardamos la alerta
     * de variaciones significativas.
     */
    if (analisisVariacion?.detectado === true) {

      // Comprobamos si ya existe una alerta activa
      // para la misma fuente y parámetro.
     
const alertaExistente = await pool.query(
  `SELECT a.id
   FROM alertas a
   LEFT JOIN mediciones m
     ON a.id_medicion = m.id
   INNER JOIN fuentes f
     ON a.id_fuente = f.id
   WHERE a.id_fuente = $1
     AND a.id_parametro = $2
     AND a.tipo = 'variacion_significativa'
     AND a.estado = 'Activa'
     AND ABS(COALESCE(m.latitud, f.latitud) - $3::numeric) <= 0.000001
     AND ABS(COALESCE(m.longitud, f.longitud) - $4::numeric) <= 0.000001
   LIMIT 1`,
  [idFuente, idParametro, latitud, longitud]
);


      // Evitamos generar alertas duplicadas.
      if (alertaExistente.rows.length === 0) {

        // Construimos el mensaje de la alerta.
        const mensaje =
          `Se detectó una variación significativa en ${catalogo.parametro}. ` +
          `Promedio histórico: ${analisisVariacion.promedioHistorico}. ` +
          `Valor actual: ${analisisVariacion.valorActual}. ` +
          `Diferencia: ${analisisVariacion.diferencia}.`;

        // Guardamos la alerta en Neon.
        await pool.query(
          `INSERT INTO alertas
             (id_fuente, id_parametro, id_medicion,
              tipo, mensaje, recomendacion, estado)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            idFuente,
            idParametro,
            resultado.rows[0].id,
            'variacion_significativa',
            mensaje,
            'Revisar el comportamiento histórico del parámetro y verificar la medición.',
            'Activa'
          ]
        );
      }
    }




   
// Devolvemos la medición y los resultados del análisis.
return res.status(201).json({

  estado: 'correcto',

  mensaje: 'Medición validada y almacenada',

  // Identificador del registro guardado en Neon.
  id: resultado.rows[0].id,

  // Resultados de las reglas de análisis.
  analisis: {

    cambioBrusco: analisisCambio,

    lecturasRepetitivas: analisisRepetitivas,

    variacionSignificativa: analisisVariacion,

    // Cantidad de mediciones anteriores disponibles.
    medicionesAnteriores: consultaAnteriores.rows.length,

    // Indica si el parámetro tiene configuración de análisis.
    parametroConfigurado: Boolean(configuracionActual)

  }

});


  } catch (error) {
    // Registramos los errores técnicos en la terminal.
    console.error('Error al registrar medición:', error);

    // Evitamos revelar información interna de PostgreSQL.
    return res.status(500).json({
      estado: 'error',
      mensaje: 'No se pudo registrar la medición'
    });
  }
});


/*
 * IMPORTACIÓN DE ARCHIVOS CSV Y JSON
 *
 * Recibimos un archivo desde React.
 * Validamos las mediciones usando las reglas del Bloque 3.
 * Registramos el archivo y las mediciones válidas en Neon.
 */

app.post('/api/archivos', upload.single('archivo'), async (req, res) => {

  // Comprobamos que el usuario haya enviado un archivo.
  if (!req.file) {
    return res.status(400).json({
      estado: 'error',
      mensaje: 'Debes seleccionar un archivo CSV o JSON'
    });
  }

  // Obtenemos el nombre original del archivo.
  const nombreArchivo = req.file.originalname;

  // Identificamos su formato.
  const formato = nombreArchivo.toLowerCase().endsWith('.csv')
    ? 'CSV'
    : nombreArchivo.toLowerCase().endsWith('.json')
      ? 'JSON'
      : null;

  // Rechazamos extensiones distintas de CSV y JSON.
  if (!formato) {
    return res.status(400).json({
      estado: 'error',
      mensaje: 'Solo se permiten archivos CSV o JSON'
    });
  }

  // Preparamos una variable para la conexión de PostgreSQL.
  let cliente;

  try {
    // Convertimos el contenido del archivo a texto.
    const texto = req.file.buffer.toString('utf8');

    // Aquí almacenaremos las filas del archivo.
    let filas;

    // Interpretamos el archivo según su formato.
    if (formato === 'JSON') {
      const contenido = JSON.parse(texto);

      // Aceptamos un arreglo de mediciones o una sola medición.
      filas = Array.isArray(contenido)
        ? contenido
        : [contenido];

    } else {
      // Convertimos el CSV en objetos usando sus encabezados.
      filas = parse(texto, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
        bom: true
      });
    }

    // Rechazamos archivos vacíos o sin mediciones.
    if (filas.length === 0) {
      return res.status(400).json({
        estado: 'error',
        mensaje: 'El archivo no contiene mediciones'
      });
    }

    // Establecemos un máximo de registros por importación.
    if (filas.length > 1000) {
      return res.status(400).json({
        estado: 'error',
        mensaje: 'El archivo supera el límite de 1000 mediciones'
      });
    }


    // Ordenamos las mediciones desde la más antigua
    // hasta la más reciente para analizar correctamente
    // los cambios y el comportamiento histórico.
    filas = filas.slice().sort((a, b) => {
      const fechaA = Date.parse(a?.fechaHora);
      const fechaB = Date.parse(b?.fechaHora);

      // Las fechas inválidas se dejan al final
      // para que posteriormente sean rechazadas.
      const validaA = Number.isFinite(fechaA);
      const validaB = Number.isFinite(fechaB);

      if (!validaA && !validaB) return 0;
      if (!validaA) return 1;
      if (!validaB) return -1;

      return fechaA - fechaB;
    });


    // Rangos técnicos propuestos en el Bloque 3 de TT1.
    const rangos = {
      temperatura: [0, 40],
      ph: [0, 14],
      turbidez: [0, 1000],
      conductividad: [0, 15000],
      tds: [0, 1000]
    };

    // Contadores de registros aceptados y rechazados.
    let aceptados = 0;
    let rechazados = 0;

    // Recuperamos una conexión del pool de PostgreSQL.
    cliente = await pool.connect();

    // Iniciamos una transacción para mantener la consistencia.
    await cliente.query('BEGIN');

    // Registramos el archivo antes de procesar sus mediciones.
    const archivo = await cliente.query(
      `INSERT INTO archivos_importados
       (nombre_archivo, formato, registros_validos, registros_rechazados)
       VALUES ($1, $2, 0, 0)
       RETURNING id`,
      [nombreArchivo, formato]
    );

    // Obtenemos el identificador asignado al archivo.
    const idArchivo = archivo.rows[0].id;

    // Procesamos cada medición del archivo.
    for (const fila of filas) {

      // Rechazamos filas que no sean objetos válidos.
      if (!fila || typeof fila !== 'object' || Array.isArray(fila)) {
        rechazados++;
        continue;
      }

      // Recuperamos los campos de cada medición.
      const {
        idFuente,
        idParametro,
        valor,
        unidad,
        latitud,
        longitud,
        fechaHora
      } = fila;

      // Convertimos los identificadores a números.
      const fuente = Number(idFuente);
      const parametro = Number(idParametro);

      // Convertimos los valores numéricos.
      const numero = Number(valor);
      const lat = Number(latitud);
      const lon = Number(longitud);

      // Verificamos campos obligatorios y tipos de datos.
      if (
        idFuente == null || String(idFuente).trim() === '' ||
        idParametro == null || String(idParametro).trim() === '' ||
        valor == null || String(valor).trim() === '' ||
        latitud == null || String(latitud).trim() === '' ||
        longitud == null || String(longitud).trim() === '' ||
        !Number.isInteger(fuente) || fuente <= 0 ||
        !Number.isInteger(parametro) || parametro <= 0 ||
        !Number.isFinite(numero) ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lon) ||
        typeof unidad !== 'string' ||
        unidad.trim() === '' ||
        typeof fechaHora !== 'string'
      ) {
        rechazados++;
        continue;
      }

      // Comprobamos los rangos de las coordenadas.
      if (
        lat < -90 || lat > 90 ||
        lon < -180 || lon > 180
      ) {
        rechazados++;
        continue;
      }

      // Validamos el formato de fecha y hora en UTC.
      if (
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(fechaHora) ||
        !Number.isFinite(Date.parse(fechaHora))
      ) {
        rechazados++;
        continue;
      }

      // Buscamos la fuente y el parámetro en Neon.
      const catalogo = await cliente.query(
        `SELECT
           f.latitud,
           f.longitud,
           p.nombre,
           p.unidad
         FROM fuentes f
         CROSS JOIN parametros p
         WHERE f.id = $1
           AND p.id = $2
           AND f.activo = TRUE`,
        [fuente, parametro]
      );

      // Rechazamos identificadores que no existan.
      if (catalogo.rows.length === 0) {
        rechazados++;
        continue;
      }

      // Obtenemos la información oficial del catálogo.
      const datosCatalogo = catalogo.rows[0];

      // Identificamos el rango técnico del parámetro.
      const nombreParametro = datosCatalogo.nombre
        .trim()
        .toLowerCase();

      const rango = rangos[nombreParametro];

      // Validamos unidad, rango técnico y ubicación de la fuente.
      if (
        !rango ||
        unidad !== datosCatalogo.unidad ||
        numero < rango[0] ||
        numero > rango[1] ||
        Math.abs(lat - Number(datosCatalogo.latitud)) > 0.000001 ||
        Math.abs(lon - Number(datosCatalogo.longitud)) > 0.000001
      ) {
        rechazados++;
        continue;
      }

      
      // Guardamos la medición válida en PostgreSQL.
      // Recuperamos también el ID para relacionar las alertas.
      const registroMedicion = await cliente.query(
        `INSERT INTO mediciones
         (id_fuente, id_parametro, valor, fecha_hora, origen, id_archivo)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [
          fuente,
          parametro,
          numero,
          fechaHora,
          'Archivo',
          idArchivo
        ]
      );

      // Identificamos la medición recién almacenada.
      const idMedicion = registroMedicion.rows[0].id;

      /*
       * CONSULTAMOS EL HISTORIAL.
       *
       * Recuperamos las tres mediciones anteriores
       * de la misma fuente y del mismo parámetro.
       */
      const consultaAnteriores = await cliente.query(
        `SELECT valor
         FROM mediciones
         WHERE id_fuente = $1
           AND id_parametro = $2
           AND (
             fecha_hora < $3
             OR (fecha_hora = $3 AND id < $4)
           )
         ORDER BY fecha_hora DESC, id DESC
         LIMIT 3`,
        [fuente, parametro, fechaHora, idMedicion]
      );

      // Convertimos los valores históricos a números.
      const valoresAnteriores = consultaAnteriores.rows.map(
        fila => Number(fila.valor)
      );

      /*
       * REGLA 1: CAMBIOS BRUSCOS.
       */
      let analisisCambio = null;

      if (valoresAnteriores.length > 0) {
        analisisCambio = detectarCambioBrusco(
          datosCatalogo.nombre,
          valoresAnteriores[0],
          numero
        );
      }

      /*
       * REGLA 2: LECTURAS REPETITIVAS.
       */
      const analisisRepetitivas =
        detectarLecturasRepetitivas(
          valoresAnteriores,
          numero
        );

      /*
       * REGLA 4: VARIACIONES SIGNIFICATIVAS.
       *
       * Utilizamos cinco mediciones históricas.
       */
      const configuracionVariacion = {
        ph: { ventana: 5, umbral: 1 },
        temperatura: { ventana: 5, umbral: 3 },
        turbidez: { ventana: 5, umbral: 10 },
        conductividad: { ventana: 5, umbral: 250 },
        tds: { ventana: 5, umbral: 50 }
      };

      
     

      // Recuperamos la configuración correspondiente.
      const configuracionActual =
        configuracionVariacion[nombreParametro];

      let analisisVariacion = null;

      if (configuracionActual) {

        // Consultamos las cinco mediciones anteriores.
        const consultaHistorica = await cliente.query(
          `SELECT valor
           FROM mediciones
           WHERE id_fuente = $1
             AND id_parametro = $2
             AND (
               fecha_hora < $3
               OR (fecha_hora = $3 AND id < $4)
             )
           ORDER BY fecha_hora DESC, id DESC
           LIMIT $5`,
          [
            fuente,
            parametro,
            fechaHora,
            idMedicion,
            configuracionActual.ventana
          ]
        );

        const valoresHistoricos = consultaHistorica.rows.map(
          fila => Number(fila.valor)
        );

        // Ejecutamos el análisis histórico.
        analisisVariacion =
          detectarVariacionSignificativa(
            valoresHistoricos,
            numero,
            configuracionActual.ventana,
            configuracionActual.umbral
          );
      }

      /*
       * FUNCIÓN AUXILIAR PARA REGISTRAR ALERTAS.
       *
       * Evitamos generar alertas duplicadas
       * para la misma fuente y parámetro.
       */
      const registrarAlerta = async (
        tipo,
        mensaje,
        recomendacion
      ) => {

        const alertaExistente = await cliente.query(
          `SELECT id
           FROM alertas
           WHERE id_fuente = $1
             AND id_parametro = $2
             AND tipo = $3
             AND estado = 'Activa'
           LIMIT 1`,
          [fuente, parametro, tipo]
        );

        if (alertaExistente.rows.length === 0) {

          await cliente.query(
            `INSERT INTO alertas
             (id_fuente, id_parametro, id_medicion,
              tipo, mensaje, recomendacion, estado)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [
              fuente,
              parametro,
              idMedicion,
              tipo,
              mensaje,
              recomendacion,
              'Activa'
            ]
          );
        }
      };

      /*
       * REGISTRO DE LA REGLA 1.
       */
      if (analisisCambio?.detectado === true) {

        await registrarAlerta(
          'cambio_brusco',
          `Se detectó un cambio brusco en ${datosCatalogo.nombre}. ` +
          `Diferencia: ${analisisCambio.diferencia.toFixed(2)}. ` +
          `Umbral de prueba: ${analisisCambio.umbral}.`,
          'Verificar la medición y revisar los registros recientes.'
        );
      }

      /*
       * REGISTRO DE LA REGLA 2.
       */
      if (analisisRepetitivas?.detectado === true) {

        await registrarAlerta(
          'lecturas_repetitivas',
          `Se detectaron ${analisisRepetitivas.cantidad} ` +
          `lecturas consecutivas con el mismo valor de ` +
          `${datosCatalogo.nombre}: ${analisisRepetitivas.valor}.`,
          'Verificar el funcionamiento del sensor y revisar las mediciones.'
        );
      }

      /*
       * REGISTRO DE LA REGLA 4.
       */
      if (analisisVariacion?.detectado === true) {

        await registrarAlerta(
          'variacion_significativa',
          `Se detectó una variación significativa en ${datosCatalogo.nombre}. ` +
          `Promedio histórico: ${analisisVariacion.promedioHistorico}. ` +
          `Valor actual: ${analisisVariacion.valorActual}. ` +
          `Diferencia: ${analisisVariacion.diferencia}.`,
          'Revisar el comportamiento histórico del parámetro y verificar la medición.'
        );
      }

      // Incrementamos el contador de mediciones aceptadas.
      aceptados++;

    }

    // Actualizamos los resultados de la importación.
    await cliente.query(
      `UPDATE archivos_importados
       SET registros_validos = $1,
           registros_rechazados = $2
       WHERE id = $3`,
      [aceptados, rechazados, idArchivo]
    );

    // Confirmamos todos los cambios en PostgreSQL.
    await cliente.query('COMMIT');

    // Enviamos los resultados de la importación al frontend.
    return res.status(201).json({
      estado: 'correcto',
      mensaje: 'Archivo procesado correctamente',
      idArchivo,
      total: filas.length,
      aceptados,
      rechazados
    });

  } catch (error) {
    // Revertimos la transacción si ocurrió un error.
    if (cliente) {
      await cliente.query('ROLLBACK');
    }

    // Registramos el error para revisarlo en la terminal.
    console.error('Error al importar archivo:', error);

    // Informamos al usuario sin revelar detalles internos.
    return res.status(400).json({
      estado: 'error',
      mensaje: 'No se pudo procesar el archivo'
    });

  } finally {
    // Liberamos la conexión con PostgreSQL.
    if (cliente) {
      cliente.release();
    }
  }
});

/*
 * BLOQUE 4: CONSULTA DE ALERTAS INFORMATIVAS
 *
 * Este endpoint recupera las alertas almacenadas
 * en PostgreSQL para mostrarlas en React.
 */

app.get('/api/alertas', async (req, res) => {
  try {

    // Consultamos las alertas y los datos relacionados
    // de las fuentes y parámetros.
    const resultado = await pool.query(`
      SELECT
        a.id,
        a.id_fuente AS "idFuente",
        a.id_parametro AS "idParametro",
        a.id_medicion AS "idMedicion",
        m.origen AS origen,
        a.tipo,
        a.mensaje,
        a.recomendacion,
        a.estado,
        a.fecha_inicio AS "fechaInicio",
        a.fecha_fin AS "fechaFin",
        f.nombre AS fuente,
        p.nombre AS parametro
      FROM alertas a

      LEFT JOIN mediciones m
    ON a.id_medicion = m.id

      -- Relacionamos cada alerta con su fuente.
      INNER JOIN fuentes f
        ON a.id_fuente = f.id

      -- LEFT JOIN permite recuperar alertas
      -- que no tienen un parámetro específico.
      LEFT JOIN parametros p
        ON a.id_parametro = p.id

      -- Mostramos primero las alertas más recientes.
      ORDER BY a.fecha_inicio DESC, a.id DESC
    `);

    // Enviamos las alertas a React en formato JSON.
    return res.json(resultado.rows);

  } catch (error) {

    // Registramos cualquier error en la terminal.
    console.error('Error al consultar alertas:', error);

    // Devolvemos un mensaje de error al frontend.
    return res.status(500).json({
      estado: 'error',
      mensaje: 'No se pudieron consultar las alertas'
    });
  }
});



/*
 * TERCERA REGLA: DETECCIÓN DE AUSENCIA DE MEDICIONES.
 *
 * Revisamos periódicamente las fuentes activas
 * para identificar cuándo dejan de enviar información.
 */

// Intervalo provisional para las pruebas: 2 minutos.
const TIEMPO_MAXIMO_SIN_MEDICION = 2;

// Frecuencia de revisión: cada 30 segundos.
const FRECUENCIA_REVISION = 30 * 1000;

// Evitamos ejecutar dos revisiones simultáneamente.
let revisionEnCurso = false;

/*
 * Función que revisa las últimas mediciones
 * recibidas por cada fuente activa.
 */
async function revisarAusenciaMediciones() {

  // Evitamos que se encimen las revisiones.
  if (revisionEnCurso) return;

  revisionEnCurso = true;

  try {

    // Consultamos las fuentes activas y su última
    // fecha de recepción mediante la API.
    const fuentes = await pool.query(`
      SELECT
        f.id,
        f.nombre,
        MAX(m.fecha_recepcion) AS ultima_recepcion
      FROM fuentes f
      LEFT JOIN mediciones m
        ON f.id = m.id_fuente
        AND m.origen = 'API'
      WHERE f.activo = TRUE
      GROUP BY f.id, f.nombre
      ORDER BY f.id
    `);

    // Analizamos cada fuente encontrada.
    for (const fuente of fuentes.rows) {

      // Si nunca recibió datos por API,
      // todavía no contamos con una referencia temporal.
      if (!fuente.ultima_recepcion) {
        continue;
      }

      // Aplicamos la tercera regla.
      const analisis = detectarAusenciaMediciones(
        fuente.ultima_recepcion,
        TIEMPO_MAXIMO_SIN_MEDICION
      );

      // Si todavía no supera el tiempo permitido,
      // continuamos con la siguiente fuente.
      if (!analisis.detectado) {
        continue;
      }

      // Comprobamos si ya existe una alerta activa.
      const alertaExistente = await pool.query(
        `SELECT id
         FROM alertas
         WHERE id_fuente = $1
           AND tipo = 'ausencia_mediciones'
           AND estado = 'Activa'
         LIMIT 1`,
        [fuente.id]
      );

      // Evitamos generar alertas duplicadas.
      if (alertaExistente.rows.length > 0) {
        continue;
      }

      // Construimos el mensaje de la alerta.
      const mensaje =
        `La fuente ${fuente.nombre} no ha enviado ` +
        `mediciones durante ${analisis.minutosSinMedicion} minutos.`;

      // Registramos la alerta en Neon.
      await pool.query(
        `INSERT INTO alertas
          (id_fuente, id_parametro, id_medicion,
           tipo, mensaje, recomendacion, estado)
         VALUES ($1, NULL, NULL, $2, $3, $4, $5)`,
        [
          fuente.id,
          'ausencia_mediciones',
          mensaje,
          'Verificar la conexión de la fuente y el funcionamiento del sistema de adquisición.',
          'Activa'
        ]
      );

      console.log(
        `Alerta de ausencia generada para ${fuente.nombre}`
      );
    }

  } catch (error) {

    // Registramos los errores sin detener el servidor.
    console.error(
      'Error al revisar ausencia de mediciones:',
      error
    );

  } finally {

    // Permitimos ejecutar la siguiente revisión.
    revisionEnCurso = false;
  }
}

// Ejecutamos una primera revisión al iniciar el servidor.
revisarAusenciaMediciones();

// Programamos las revisiones posteriores.
setInterval(
  revisarAusenciaMediciones,
  FRECUENCIA_REVISION
);



// Iniciamos el servidor.
app.listen(PORT, () => {
  console.log(`API disponible en el puerto ${PORT}`);
});
