# Prototipo web de monitoreo de cuerpos de agua — TT1

Avance demostrable de **frontend**, basado en los seis bloques de análisis y diseño de TT1. No es el sistema final.

## Requisitos
- Node.js compatible con Vite 8 (22.12 o superior; recomendado 22 LTS actualizado).
- VS Code y conexión a internet para instalar dependencias y ver el mapa base de OpenStreetMap.

## Ejecutar
1. Descomprimir el ZIP y abrir **la carpeta `prototipo_web_tt1`** en VS Code.
2. En **Terminal > New Terminal**, ejecutar:
   ```bash
   npm install
   npm run dev
   ```
3. Abrir el enlace local que muestre Vite (habitualmente `http://localhost:5173`).

## Qué funciona
- Navegación entre seis secciones.
- Tarjetas de indicadores y gráfica de series temporales con Recharts.
- Mapa geográfico interactivo con React Leaflet y OpenStreetMap.
- Consulta y búsqueda de mediciones de prueba por parámetro.
- Exportación de datos visibles a CSV.
- Carga ilustrativa de archivos `.json` o `.csv` con comprobación básica en el navegador.
- Alertas de ejemplo y perfil de demostración.

## Qué NO está implementado
- API REST, Express, PostgreSQL, JWT, recepción del ESP32, validación completa de backend ni motor real de alertas.
- La carga de archivos no guarda datos en un servidor y su lector CSV es básico (no soporta correctamente todos los casos de comillas/comas escapadas).
- Los puntos del mapa son ubicaciones **ilustrativas de prueba**, no estaciones reales.
- Los valores simulados y los rangos no deben interpretarse como evaluación normativa de calidad del agua.

## Ruta de desarrollo (próximo paso)
Crear `server/` con Express, endpoint `POST /api/mediciones` y `GET /api/mediciones`; conectar PostgreSQL y reemplazar los arreglos simulados del frontend con respuestas reales de la API.

## Campos de ejemplo JSON
```json
[{"idFuente":1,"idParametro":2,"valor":7.2,"unidad":"sin_unidad","latitud":19.4326,"longitud":-99.1332,"fechaHora":"2026-11-28T14:00:00Z"}]
```
