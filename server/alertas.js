
/*
 * BLOQUE 4: ALERTAS INFORMATIVAS
 *
 * Primera regla: detección de cambios bruscos.
 *
 * Comparamos dos mediciones consecutivas
 * del mismo parámetro y de la misma fuente.
 */

// Umbrales provisionales para las pruebas.
// No representan límites normativos del agua.
const UMBRALES_CAMBIO = {
  ph: 2,
  temperatura: 5,
  turbidez: 20,
  conductividad: 500,
  tds: 100
};

/*
 * Función para analizar un cambio brusco.
 *
 * Recibe el nombre del parámetro y dos valores.
 * Devuelve un resultado indicando si existe
 * una variación superior al umbral configurado.
 */
export function detectarCambioBrusco(
  nombreParametro,
  valorAnterior,
  valorActual
) {

  // Normalizamos el nombre del parámetro.
  const nombre = String(nombreParametro)
    .trim()
    .toLowerCase();

  // Recuperamos el umbral configurado.
  const umbral = UMBRALES_CAMBIO[nombre];

  // Si no existe una regla para el parámetro,
  // no generamos ninguna alerta.
  if (umbral === undefined) {
    return {
      detectado: false,
      motivo: 'Parámetro sin umbral configurado'
    };
  }

  // Convertimos los valores a números.
  const anterior = Number(valorAnterior);
  const actual = Number(valorActual);

  // Comprobamos que ambos valores sean válidos.
  if (
    !Number.isFinite(anterior) ||
    !Number.isFinite(actual)
  ) {
    return {
      detectado: false,
      motivo: 'Valores numéricos inválidos'
    };
  }

  // Calculamos la diferencia absoluta.
  const diferencia = Math.abs(actual - anterior);

  // Comprobamos si supera el umbral.
  return {
    detectado: diferencia > umbral,
    diferencia,
    umbral
  };
}



/*
 * Segunda regla: detección de lecturas repetitivas.
 *
 * Comprobamos si cuatro mediciones consecutivas
 * de la misma fuente y parámetro tienen el mismo valor.
 */
export function detectarLecturasRepetitivas(
  valoresAnteriores,
  valorActual
) {

  // Definimos la cantidad de lecturas necesarias.
  const cantidadLecturas = 4;

  // Verificamos que existan al menos tres lecturas anteriores.
  if (
    !Array.isArray(valoresAnteriores) ||
    valoresAnteriores.length < cantidadLecturas - 1
  ) {
    return {
      detectado: false,
      motivo: 'No existen suficientes mediciones anteriores'
    };
  }

  // Convertimos los valores anteriores a números.
  const valores = [
    ...valoresAnteriores.map(Number),
    Number(valorActual)
  ];

  // Comprobamos que todos los valores sean numéricos.
  if (!valores.every(Number.isFinite)) {
    return {
      detectado: false,
      motivo: 'Existen valores numéricos inválidos'
    };
  }

  // Tomamos el primer valor como referencia.
  const referencia = valores[0];

  // Comparamos las cuatro mediciones.
  const detectado = valores.every(
    valor => Math.abs(valor - referencia) <= 0.000001
  );

  return {
    detectado,
    cantidad: cantidadLecturas,
    valor: referencia
  };
}



/*
 * Tercera regla: detección de ausencia de mediciones.
 *
 * Comprobamos cuánto tiempo ha transcurrido
 * desde la última medición recibida de una fuente.
 *
 * El intervalo será configurable y provisional
 * mientras se define la comunicación con los sensores.
 */

export function detectarAusenciaMediciones(
  fechaUltimaMedicion,
  tiempoMaximoMinutos,
  fechaActual = new Date()
) {

  // Convertimos las fechas a milisegundos.
  const ultimaMedicion = new Date(fechaUltimaMedicion);
  const ahora = new Date(fechaActual);

  // Verificamos que las fechas sean válidas.
  if (
    Number.isNaN(ultimaMedicion.getTime()) ||
    Number.isNaN(ahora.getTime())
  ) {
    return {
      detectado: false,
      motivo: 'Las fechas proporcionadas no son válidas'
    };
  }

  // Verificamos que el intervalo sea positivo.
  if (
    !Number.isFinite(tiempoMaximoMinutos) ||
    tiempoMaximoMinutos <= 0
  ) {
    return {
      detectado: false,
      motivo: 'El intervalo debe ser mayor que cero'
    };
  }

  // Calculamos los minutos transcurridos.
  const minutosSinMedicion =
    (ahora.getTime() - ultimaMedicion.getTime()) / 60000;

  // Evitamos considerar fechas futuras como ausencia.
  if (minutosSinMedicion < 0) {
    return {
      detectado: false,
      motivo: 'La última medición tiene una fecha futura'
    };
  }

  // Comprobamos si se superó el intervalo permitido.
  return {
    detectado: minutosSinMedicion >= tiempoMaximoMinutos,
    minutosSinMedicion: Number(minutosSinMedicion.toFixed(2)),
    tiempoMaximoMinutos
  };
}



/*
 * Cuarta regla: detección de variaciones significativas.
 *
 * Analizamos un conjunto de mediciones históricas
 * del mismo parámetro y de la misma fuente.
 *
 * Calculamos el promedio histórico y lo comparamos
 * con el valor de la medición actual.
 */

export function detectarVariacionSignificativa(
  valoresHistoricos,
  valorActual,
  ventanaAnalisis,
  umbralVariacion
) {

  // Comprobamos que el historial sea un arreglo.
  if (!Array.isArray(valoresHistoricos)) {
    return {
      detectado: false,
      motivo: 'El historial de mediciones no es válido'
    };
  }

  // Verificamos que la ventana de análisis sea válida.
  if (
    !Number.isInteger(ventanaAnalisis) ||
    ventanaAnalisis < 2
  ) {
    return {
      detectado: false,
      motivo: 'La ventana debe contener al menos dos mediciones'
    };
  }

  // Comprobamos que exista un umbral positivo.
  if (
    !Number.isFinite(umbralVariacion) ||
    umbralVariacion <= 0
  ) {
    return {
      detectado: false,
      motivo: 'El umbral de variación no es válido'
    };
  }

  // Verificamos que existan suficientes registros históricos.
  if (valoresHistoricos.length < ventanaAnalisis) {
    return {
      detectado: false,
      motivo: 'No existen suficientes mediciones históricas'
    };
  }

  // Tomamos las mediciones históricas más recientes.
  const historial = valoresHistoricos
    .slice(0, ventanaAnalisis)
    .map(Number);

  // Convertimos la medición actual a número.
  const actual = Number(valorActual);

  // Comprobamos que los valores sean numéricos.
  if (
    !historial.every(Number.isFinite) ||
    !Number.isFinite(actual)
  ) {
    return {
      detectado: false,
      motivo: 'Existen valores numéricos inválidos'
    };
  }

  // Calculamos el promedio de las mediciones históricas.
  const promedioHistorico =
    historial.reduce((suma, valor) => suma + valor, 0)
    / ventanaAnalisis;

  // Calculamos la diferencia respecto al promedio.
  const diferencia = Math.abs(actual - promedioHistorico);

  // Comprobamos si la diferencia supera el umbral.
  return {
    detectado: diferencia > umbralVariacion,
    promedioHistorico: Number(promedioHistorico.toFixed(4)),
    valorActual: actual,
    diferencia: Number(diferencia.toFixed(4)),
    umbralVariacion,
    ventanaAnalisis
  };
}
