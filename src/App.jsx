import React, { useEffect, useMemo, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  useMapEvents
} from 'react-leaflet';
import { ResponsiveContainer, LineChart, Line, CartesianGrid, XAxis, YAxis, Tooltip } from 'recharts';
import { LayoutDashboard, Table2, MapPinned, Bell, Upload, UserCircle2, Waves, Download, Search, Droplets, Activity, Database, CircleAlert, Menu, X } from 'lucide-react';


// Dirección del backend según el entorno.
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

// Parámetros registrados en nuestra base de datos Neon.
const PARAMETROS = [
  {
    id: 1,
    nombre: 'pH',
    unidad: 'sin_unidad',
    min: 0,
    max: 14,
    base: 7.2
  },
  {
    id: 2,
    nombre: 'Turbidez',
    unidad: 'NTU',
    min: 0,
    max: 1000,
    base: 18.7
  }
];

const SITIOS = [
  { nombre:'Punto de prueba A', latitud:19.4326, longitud:-99.1332 },
  { nombre:'Punto de prueba B', latitud:19.4048, longitud:-99.1195 },
  { nombre:'Punto de prueba C', latitud:19.4580, longitud:-99.1730 },
  { nombre:'Punto de prueba D', latitud:19.3675, longitud:-99.1590 }
];
const fechaISO = (i) => new Date(Date.UTC(2026, 10, 28, 14, 0, 0) + i * 600000).toISOString();

const INICIALES = Array.from({length:40},(_,i)=>{
  // Seleccionamos un parámetro existente.
  const p = PARAMETROS[i % PARAMETROS.length];

  // Seleccionamos una fuente de prueba.
  const s = SITIOS[Math.floor(i / PARAMETROS.length) % SITIOS.length];

  // Generamos una variación simulada.
  const variacion = Math.sin(i * 1.73) * Math.max(p.base * .09, .2);

  // Construimos el registro.
  return {
    id: i + 1,
    idFuente: Math.floor(i / PARAMETROS.length) % SITIOS.length + 1,
    idParametro: p.id,
    parametro: p.nombre,
    valor: +Math.max(0, p.base + variacion).toFixed(2),
    unidad: p.unidad,
    ...s,
    fechaHora: fechaISO(i),
    origen: 'Simulación'
  };
});

const ALERTAS=[
  {tipo:'Cambio brusco',fuente:'Punto de prueba B',mensaje:'Variación simulada entre mediciones consecutivas.',estado:'Activa',fecha:'28/11/2026 18:20'},
  {tipo:'Lecturas repetitivas',fuente:'Punto de prueba C',mensaje:'Secuencia de valores idénticos en escenario de prueba.',estado:'Finalizada',fecha:'28/11/2026 17:40'},
  {tipo:'Ausencia de mediciones',fuente:'Punto de prueba D',mensaje:'Interrupción simulada en la recepción de información.',estado:'Activa',fecha:'28/11/2026 16:50'}
];
const NAV = [
  ['inicio', 'Resumen', LayoutDashboard],
  ['consulta', 'Consulta de mediciones', Table2],
  ['mapa', 'Mapa geográfico', MapPinned],
  ['registro', 'Registro manual', Activity],
  ['alertas', 'Alertas informativas', Bell],
  ['carga', 'Carga de archivos', Upload],
  ['perfil', 'Perfil de usuario', UserCircle2]
];
function descargarCSV(datos){
  const columnas=['id','idFuente','idParametro','parametro','valor','unidad','latitud','longitud','fechaHora','origen'];
  const csv=[columnas.join(','),...datos.map(r=>columnas.map(k=>String(r[k]??'').replaceAll('"','""')).map(s=>'"'+s+'"').join(','))].join('\r\n');
  const url=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='mediciones_demo.csv';a.click();URL.revokeObjectURL(url);
}
function Mapa({datos}){return <div className="map"><MapContainer center={[19.42,-99.15]} zoom={11} scrollWheelZoom={false} style={{height:'100%',width:'100%'}}><TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />{datos.map(r=><CircleMarker key={r.id} center={[r.latitud,r.longitud]} radius={7} pathOptions={{color:'#087e91',fillColor:'#17b2ad',fillOpacity:.5,weight:1.5}}><Popup><b>{r.nombre}</b><br/>{r.parametro}: {r.valor} {r.unidad==='sin_unidad'?'':r.unidad}<br/>{new Date(r.fechaHora).toLocaleString('es-MX')}</Popup></CircleMarker>)}</MapContainer></div>}

// Componente que detecta la selección de un punto en el mapa.
function SelectorPunto({ onSeleccionar, posicion }) {

  // Detectamos los clics realizados sobre el mapa.
  useMapEvents({
    click(e) {

      // Recuperamos las coordenadas del punto seleccionado.
      const coordenadas = {
        latitud: Number(e.latlng.lat.toFixed(6)),
        longitud: Number(e.latlng.lng.toFixed(6))
      };

      // Enviamos las coordenadas al formulario.
      onSeleccionar(coordenadas);
    }
  });

  // Mostramos un marcador en el punto seleccionado.
  return posicion ? (
    <CircleMarker
      center={[posicion.latitud, posicion.longitud]}
      radius={9}
      pathOptions={{
        color: '#087e91',
        fillColor: '#17b2ad',
        fillOpacity: 0.9
      }}
    >
      <Popup>
        Ubicación seleccionada
      </Popup>
    </CircleMarker>
  ) : null;
}

// Mapa utilizado para registrar ubicaciones manualmente.
function MapaSelector({ posicion, onSeleccionar }) {

  return (
    <div className="map">

      <MapContainer
        center={[19.42, -99.15]}
        zoom={11}
        scrollWheelZoom={true}
        style={{
          height: '100%',
          width: '100%'
        }}
      >

        <TileLayer
          attribution='&copy; OpenStreetMap contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <SelectorPunto
          posicion={posicion}
          onSeleccionar={onSeleccionar}
        />

      </MapContainer>

    </div>
  );
}



function Grafica({ datos, parametro }) {

  // Filtramos las mediciones del parámetro seleccionado.
  const serie = datos
    .filter(d => d.parametro === parametro)
    .sort((a, b) =>
      new Date(a.fechaHora) - new Date(b.fechaHora)
    )
    .map(d => {

      // Identificamos si el registro fue manual.
      const esManual =
        String(d.origen || '').toLowerCase() === 'manual';

      return {
        hora: new Date(d.fechaHora).toLocaleTimeString(
          'es-MX',
          { hour: '2-digit', minute: '2-digit' }
        ),

        // Mediciones automáticas.
        automatico: esManual ? null : Number(d.valor),

        // Mediciones capturadas manualmente.
        manual: esManual ? Number(d.valor) : null
      };
    });

  return (
    <>
      <div className="chart">

        <ResponsiveContainer width="100%" height="100%">

          <LineChart
            data={serie}
            margin={{ top: 12, right: 22, left: 0, bottom: 0 }}
          >

            <CartesianGrid
              strokeDasharray="3 5"
              stroke="#ecf1f4"
            />

            <XAxis
              dataKey="hora"
              tick={{ fontSize: 11 }}
            />

            <YAxis
              domain={['auto', 'auto']}
              tick={{ fontSize: 11 }}
            />

            <Tooltip />

            {/* Mediciones automáticas: turquesa. */}
            <Line
              type="monotone"
              dataKey="automatico"
              name="Automático (ESP32/API)"
              stroke="#0d919b"
              strokeWidth={3}
              dot={{ r: 3 }}
              connectNulls={true}
            />

            {/* Mediciones manuales: naranja. */}
            <Line
              type="monotone"
              dataKey="manual"
              name="Registro manual"
              stroke="#E59A36"
              strokeWidth={3}
              dot={{ r: 4 }}
              connectNulls={true}
            />

          </LineChart>

        </ResponsiveContainer>

      </div>

      {/* Leyenda de la gráfica. */}
      <div style={{
        display: 'flex',
        justifyContent: 'center',
        gap: '24px',
        marginTop: '10px',
        fontSize: '12px'
      }}>

        <span>
          <span style={{ color: '#0d919b' }}>●</span>
          {' '}Automático (ESP32/API)
        </span>

        <span>
          <span style={{ color: '#E59A36' }}>●</span>
          {' '}Registro manual
        </span>

      </div>
    </>
  );
}
function Tabla({datos}){return <div className="table-scroll"><table><thead><tr>{['ID','Fuente','Parámetro','Valor','Unidad','Fecha y hora','Origen'].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{datos.slice(0,40).map(r=><tr key={r.id}><td>#{r.id}</td><td>{r.nombre}</td><td>{r.parametro}</td><td className="number">{r.valor}</td><td>{r.unidad}</td><td>{new Date(r.fechaHora).toLocaleString('es-MX')}</td><td><span className="chip">{r.origen}</span></td></tr>)}{datos.length===0&&<tr><td colSpan="7">No hay mediciones para este filtro.</td></tr>}</tbody></table></div>}
export default function App(){
  
const [pantalla, setPantalla] = useState('inicio');
const [parametro, setParametro] = useState('Todos');
const [busqueda, setBusqueda] = useState('');
const [datos, setDatos] = useState([]);

// Guardamos los parámetros recibidos desde PostgreSQL.
const [catalogoParametros, setCatalogoParametros] = useState([]);

// Estados para registrar mediciones manualmente.
const [parametroManual, setParametroManual] = useState('');
const [valorManual, setValorManual] = useState('');
const [fechaManual, setFechaManual] = useState('');
const [posicionManual, setPosicionManual] = useState(null);

// Mensajes del registro manual.
const [mensajeManual, setMensajeManual] = useState('');
// Almacena los resultados del análisis de la medición.
const [resultadoAnalisisManual, setResultadoAnalisisManual] = useState(null);
const [guardandoManual, setGuardandoManual] = useState(false);


const [importacion, setImportacion] = useState('');
const [menu, setMenu] = useState(false);


  // BLOQUE 4: Guardamos las alertas reales obtenidas desde Neon.
  const [alertas, setAlertas] = useState([]);

  // Identificamos si ocurrió un error al consultar las alertas.
  const [errorAlertas, setErrorAlertas] = useState('');


// Estado de carga de la API.
const [cargando, setCargando] = useState(true);

// Estado para identificar errores de conexión.
const [errorApi, setErrorApi] = useState('');


useEffect(() => {

  // Función para consultar las mediciones del backend.
  const cargarMediciones = async () => {

    try {

      // Realizamos una solicitud HTTP GET a nuestra API.
      const respuesta = await fetch(
        API_URL + '/api/mediciones'
      );

      // Comprobamos si la respuesta fue correcta.
      if (!respuesta.ok) {
        throw new Error('No se pudieron obtener las mediciones');
      }

      // Convertimos la respuesta JSON en datos de JavaScript.
      const registros = await respuesta.json();

      // Guardamos los registros recibidos en el estado.
      setDatos(registros);

      // Limpiamos cualquier error anterior.
      setErrorApi('');

    } catch (error) {

      // Guardamos el mensaje del error.
      setErrorApi(error.message);

    } finally {

      // Indicamos que terminó la consulta.
      setCargando(false);

    }
  };

  // Ejecutamos la consulta.
  cargarMediciones();
 // BLOQUE 4: Consultamos las alertas almacenadas en Neon.
  const cargarAlertas = async () => {
    try {
      // Solicitamos las alertas a nuestra API Express.
      const respuesta = await fetch(
        '${import.meta.env.VITE_API_URL}/api/alertas'
      );

      // Comprobamos que el servidor responda correctamente.
      if (!respuesta.ok) {
        throw new Error('No se pudieron consultar las alertas');
      }

      // Convertimos la respuesta JSON en un arreglo.
      const registros = await respuesta.json();

      // Guardamos las alertas recibidas en React.
      setAlertas(registros);

      // Limpiamos errores anteriores.
      setErrorAlertas('');

    } catch (error) {
      // Mostramos el error y evitamos conservar información anterior.
      setErrorAlertas(error.message);
      setAlertas([]);
    }
  };

  // Ejecutamos la consulta de alertas.
  cargarAlertas();




}, []);

  


/* NUEVO BLOQUE: Consultar parámetros desde Neon. */
useEffect(() => {

  const cargarParametros = async () => {
    try {

      const respuesta = await fetch(
        'http://localhost:3000/api/parametros'
      );

      if (!respuesta.ok) {
        throw new Error('No se pudieron consultar los parámetros');
      }

      const registros = await respuesta.json();

      setCatalogoParametros(registros);

    } catch (error) {

      console.error('Error al cargar parámetros:', error);

    }
  };

  cargarParametros();

}, []);


  const filtrados=useMemo(()=>datos.filter(r=>(parametro==='Todos'||r.parametro===parametro)&&`${r.nombre} ${r.parametro}`.toLowerCase().includes(busqueda.toLowerCase())),[datos,parametro,busqueda]);
  const elegido=parametro==='Todos'?'pH':parametro;
  // Contamos los parámetros registrados en Neon.
const parametrosDisponibles = new Set(
  datos.map(d => d.idParametro)
).size;

// Contamos las fuentes de monitoreo registradas en Neon.
const fuentesDisponibles = new Set(
  datos.map(d => d.idFuente)
).size;

  
  const nombrePantalla=NAV.find(x=>x[0]===pantalla)?.[1]??'Resumen';

  
// Registra una medición capturada manualmente.
const registrarMedicionManual = async (e) => {

  // Evitamos que el formulario recargue la página.
  e.preventDefault();

  // Buscamos el parámetro seleccionado en Neon.
  const parametroSeleccionado = catalogoParametros.find(
    p => p.id === Number(parametroManual)
  );

  // Convertimos el valor introducido a número.
  const valor = Number(valorManual);

  // Recuperamos las coordenadas seleccionadas o escritas.
  const latitud = Number(posicionManual?.latitud);
  const longitud = Number(posicionManual?.longitud);

  // Comprobamos que todos los campos estén completos.
  if (
    !parametroSeleccionado ||
    valorManual === '' ||
    !Number.isFinite(valor) ||
    !fechaManual ||
    !Number.isFinite(latitud) ||
    !Number.isFinite(longitud)
  ) {
    setMensajeManual('Completa todos los campos y selecciona una ubicación.');
    return;
  }

  // Indicamos que estamos guardando.
  setGuardandoManual(true);
  setMensajeManual('Guardando medición...');

  try {

    // Enviamos la medición al backend.
    const respuesta = await fetch(
      API_URL + '/api/mediciones',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({

          // ID 5 corresponde a Registro manual.
          idFuente: 5,

          // Identificador del parámetro seleccionado.
          idParametro: parametroSeleccionado.id,

          // Valor introducido por el profesor.
          valor: valor,

          // Unidad recuperada del catálogo de Neon.
          unidad: parametroSeleccionado.unidad,

          // Coordenadas del mapa o capturadas manualmente.
          latitud: latitud,
          longitud: longitud,

          // Convertimos la fecha local a formato UTC.
          fechaHora: new Date(fechaManual).toISOString(),

          // Identificamos el origen del registro.
          origen: 'Manual'
        })
      }
    );

    // Recuperamos la respuesta del servidor.
    const resultado = await respuesta.json();

    // Comprobamos si el backend rechazó el registro.
    if (!respuesta.ok) {
      throw new Error(resultado.mensaje || 'No se pudo guardar la medición');
    }

    // Guardamos los resultados del análisis devueltos por el backend.
setResultadoAnalisisManual(resultado.analisis || null);

    // Actualizamos la tabla con los registros de Neon.
    const consulta = await fetch(
      API_URL + '/api/mediciones'
    );

    if (consulta.ok) {
      const registros = await consulta.json();
      setDatos(registros);
    }



// Consultamos nuevamente las alertas generadas por el backend.
const consultaAlertas = await fetch(
  '${import.meta.env.VITE_API_URL}/api/alertas'
);

// Actualizamos las alertas almacenadas en React.
if (consultaAlertas.ok) {
  const alertasActualizadas = await consultaAlertas.json();

  setAlertas(alertasActualizadas);
}




    // Mostramos la confirmación.
    setMensajeManual('Medición registrada correctamente en Neon.');

    // Limpiamos el formulario.
    setParametroManual('');
    setValorManual('');
    setFechaManual('');
    setPosicionManual(null);

  } catch (error) {

    // Mostramos el error correspondiente.
    setMensajeManual(error.message);

  } finally {

    // Finalizamos el estado de guardado.
    setGuardandoManual(false);

  }
};

  


const importar = async (e) => {

  // Obtenemos el archivo seleccionado por el usuario.
  const archivo = e.target.files?.[0];

  // Si no se seleccionó ningún archivo, terminamos.
  if (!archivo) return;

  // Comprobamos que sea un archivo CSV o JSON.
  const nombre = archivo.name.toLowerCase();

  if (!nombre.endsWith('.csv') && !nombre.endsWith('.json')) {
    setImportacion('Selecciona un archivo CSV o JSON.');
    e.target.value = '';
    return;
  }

  // Mostramos un mensaje mientras se procesa el archivo.
  setImportacion('Enviando archivo al servidor...');

  try {

    // Creamos un formulario para enviar el archivo.
    const formulario = new FormData();

    // El nombre "archivo" coincide con upload.single('archivo')
    // definido en nuestro backend Express.
    formulario.append('archivo', archivo);

    // Enviamos el archivo a nuestra API REST.
    const respuesta = await fetch(
      'http://localhost:3000/api/archivos',
      {
        method: 'POST',
        body: formulario
      }
    );

    // Convertimos la respuesta del servidor a JSON.
    const resultado = await respuesta.json();

    // Si el servidor rechazó el archivo, mostramos el error.
    if (!respuesta.ok) {
      throw new Error(
        resultado.mensaje || 'No se pudo importar el archivo'
      );
    }

    // Consultamos nuevamente todas las mediciones de Neon.
    const consulta = await fetch(
      API_URL + '/api/mediciones'
    );

    // Verificamos que la consulta se haya realizado correctamente.
    if (!consulta.ok) {
      throw new Error(
        'El archivo se importó, pero no se pudieron actualizar las mediciones'
      );
    }

    // Obtenemos los registros actualizados de PostgreSQL.
    const mediciones = await consulta.json();

    // Actualizamos React con los datos realmente almacenados.
    setDatos(mediciones);

    // Mostramos el resultado de la importación.
    setImportacion(
      `Archivo: ${archivo.name}. ` +
      `Registros procesados: ${resultado.total}. ` +
      `Aceptados: ${resultado.aceptados}. ` +
      `Rechazados: ${resultado.rechazados}. ` +
      `Identificador del archivo: ${resultado.idArchivo}.`
    );

  } catch (error) {

    // Mostramos el error sin cerrar la página.
    setImportacion(
      `No se pudo completar la operación: ${error.message}`
    );

  } finally {

    // Limpiamos el selector para permitir volver a elegir el archivo.
    e.target.value = '';

  }
};

  return <div className="app"><aside className={`sidebar ${menu?'open':''}`}><div className="brand"><div className="logo"><Waves size={23}/></div><div><b>Monitoreo de agua</b><small>Prototipo de TT1</small></div><button className="close-menu" onClick={()=>setMenu(false)}><X size={20}/></button></div><div className="nav-label">NAVEGACIÓN</div><nav>{NAV.map(([id,t,Icon])=><button key={id} className={pantalla===id?'active':''} onClick={()=>{setPantalla(id);setMenu(false)}}><Icon size={19}/>{t}</button>)}</nav><div className="sidebar-foot"><span className="online-dot"/>Demostración local <small>Datos simulados / sin backend</small></div></aside><main className="main"><header className="header"><button className="hamburger" onClick={()=>setMenu(!menu)}><Menu size={21}/></button><div className="breadcrumb">Sistema de monitoreo <span>/</span> <b>{nombrePantalla}</b></div><span className="demo-badge">PROTOTIPO · DATOS DE PRUEBA</span></header><section className="content"><div className="page-heading"><div><div className="eyebrow">PROYECTO TERMINAL I</div><h1>{pantalla==='inicio'?'Panel general':nombrePantalla}</h1><p>{pantalla==='inicio'?'Vista general de las mediciones de calidad del agua.': 'Propuesta funcional de interfaz para el monitoreo de cuerpos de agua.'}</p></div>{['inicio','consulta'].includes(pantalla)&&<button className="primary" onClick={()=>descargarCSV(filtrados)}><Download size={17}/> Exportar CSV</button>}</div>

{cargando && (
  <div className="notice">
    Consultando mediciones del servidor...
  </div>
)}

{errorApi && (
  <div className="notice">
    Error de conexión: {errorApi}
  </div>
)}

{!cargando && !errorApi && (
  <div className="notice">
    API conectada correctamente. Registros recibidos: {datos.length}
  </div>
)}

{pantalla==='inicio'&&<><div className="stats"><div className="stat"><span><Database size={20}/></span><small>Registros disponibles</small><strong>{datos.length}</strong><em>Registros almacenados en Neon</em></div><div className="stat"><span><Droplets size={20}/></span><small>Variables monitoreadas</small><strong>{parametrosDisponibles}</strong><em>Parámetros registrados en Neon</em></div><div className="stat"><span><MapPinned size={20}/></span><small>Fuentes simuladas</small><strong>{fuentesDisponibles}</strong><em>Fuentes registradas en Neon</em></div>
<div className="stat">
  {/* Icono de las alertas del sistema. */}
  <span>
    <CircleAlert size={20}/>
  </span>

  {/* Nombre del indicador. */}
  <small>Alertas activas</small>

  {/* Contamos las alertas activas recibidas de Neon. */}
  <strong>
    {alertas.filter(a => a.estado === 'Activa').length}
  </strong>

  {/* Descripción del indicador. */}
  <em>Alertas registradas en PostgreSQL</em>
</div>
</div><div className="two-col"><div className="panel"><div className="panel-title"><div><h2>Comportamiento de mediciones</h2><small>Serie temporal de prueba</small></div><select value={parametro} onChange={e=>setParametro(e.target.value)}><option value="Todos">pH (predeterminado)</option>{catalogoParametros.map(p=><option key={p.id}>{p.nombre}</option>)}</select></div><Grafica datos={datos} parametro={elegido}/></div><div className="panel"><div className="panel-title"><div><h2>Ubicaciones de prueba</h2><small>Coordenadas ilustrativas en CDMX</small></div></div><Mapa datos={filtrados.slice(0,16)}/></div></div><div className="panel"><div className="panel-title"><div><h2>Mediciones recientes</h2><small>Vista previa de los registros</small></div><button className="linkbtn" onClick={()=>setPantalla('consulta')}>Ver todas</button></div><Tabla datos={filtrados.slice(-8).reverse()}/></div></>}
{pantalla==='consulta'&&<><div className="panel filters"><label><Search size={17}/><input value={busqueda} onChange={e=>setBusqueda(e.target.value)} placeholder="Buscar sitio o parámetro"/></label><select value={parametro} onChange={e=>setParametro(e.target.value)}><option>Todos</option>{catalogoParametros.map(p=><option key={p.id}>{p.nombre}</option>)}</select><span>{filtrados.length} resultados</span></div><div className="panel"><div className="panel-title"><h2>Registros de mediciones</h2></div><Tabla datos={filtrados}/></div><div className="panel"><div className="panel-title"><h2>Historial temporal: {elegido}</h2></div><Grafica datos={filtrados} parametro={elegido}/></div></>}
{pantalla==='mapa'&&<div className="panel"><div className="panel-title"><div><h2>Mapa de ubicaciones</h2><small>Selecciona un punto para ver su medición</small></div><select value={parametro} onChange={e=>setParametro(e.target.value)}><option>Todos</option>{catalogoParametros.map(p=><option key={p.id}>{p.nombre}</option>)}</select></div><div className="map-large"><Mapa datos={filtrados}/></div></div>}



{/* BLOQUE: FORMULARIO DE REGISTRO MANUAL */}
{pantalla === 'registro' && (
  <div className="panel">

    <div className="panel-title">
      <div>
        <h2>Nueva medición</h2>
        <small>
          Registra manualmente los datos de calidad del agua.
        </small>
      </div>
    </div>

    <form onSubmit={registrarMedicionManual}>

      {/* Selección del parámetro y captura del valor. */}
      <div className="manual-grid">

        <label>
          Parámetro
          <select
            value={parametroManual}
            onChange={(e) => setParametroManual(e.target.value)}
            required
          >
            <option value="">Selecciona un parámetro</option>

            {catalogoParametros.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </select>
        </label>

        <label>
          Unidad
          <input
            type="text"
            value={
              catalogoParametros.find(
                p => p.id === Number(parametroManual)
              )?.unidad || ''
            }
            readOnly
            placeholder="Se asigna automáticamente"
          />
        </label>

        <label>
          Valor medido
          <input
            type="number"
            step="any"
            value={valorManual}
            onChange={(e) => setValorManual(e.target.value)}
            placeholder="Introduce el valor"
            required
          />
        </label>

        <label>
          Fecha y hora
          <input
            type="datetime-local"
            value={fechaManual}
            onChange={(e) => setFechaManual(e.target.value)}
            required
          />
        </label>

      </div>

      {/* Selección de ubicación geográfica. */}
      <div className="panel-title">
        <div>
          <h2>Ubicación de la medición</h2>
          <small>
            Selecciona un punto en el mapa o introduce las coordenadas.
          </small>
        </div>
      </div>

      <div style={{ height: '380px', width: '100%' }}>
        <MapaSelector
          posicion={
            posicionManual &&
            posicionManual.latitud !== '' &&
            posicionManual.longitud !== ''
              ? {
                  latitud: Number(posicionManual.latitud),
                  longitud: Number(posicionManual.longitud)
                }
              : null
          }
          onSeleccionar={(coordenadas) =>
            setPosicionManual(coordenadas)
          }
        />
      </div>

      {/* Coordenadas editables. */}
      <div className="manual-grid">

        <label>
          Latitud
          <input
            type="number"
            step="any"
            value={posicionManual?.latitud ?? ''}
            onChange={(e) =>
              setPosicionManual(prev => ({
                ...(prev || {}),
                latitud: e.target.value
              }))
            }
            placeholder="Ej. 19.432600"
            required
          />
        </label>

        <label>
          Longitud
          <input
            type="number"
            step="any"
            value={posicionManual?.longitud ?? ''}
            onChange={(e) =>
              setPosicionManual(prev => ({
                ...(prev || {}),
                longitud: e.target.value
              }))
            }
            placeholder="Ej. -99.133200"
            required
          />
        </label>

      </div>

      {/* Mensajes de confirmación o error. */}
      {mensajeManual && (
        <div className="notice">
          {mensajeManual}
        </div>
      )}

      {/* Botón para guardar. */}
      <button
        type="submit"
        className="primary"
        disabled={guardandoManual || catalogoParametros.length === 0}
      >
        {guardandoManual
          ? 'Guardando medición...'
          : 'Registrar medición'}
      </button>

    </form>

           


  </div>
)}




{pantalla === 'alertas' && (
  <div className="panel">

    {/* Título de la sección de alertas. */}
    <div className="panel-title">
      <div>
        <h2>Alertas informativas</h2>
        <small>
          Alertas registradas automáticamente en PostgreSQL.
        </small>
      </div>
    </div>

    {/* Mostramos un mensaje si falla la consulta a la API. */}
    {errorAlertas && (
      <div className="notice">
        Error al consultar alertas: {errorAlertas}
      </div>
    )}

    {/* Si no hay alertas ni errores, mostramos este mensaje. */}
    {!errorAlertas && alertas.length === 0 && (
      <div className="notice">
        No hay alertas registradas.
      </div>
    )}

    {/* Recorremos las alertas recibidas desde Neon. */}
    <div className="alerts">
      {alertas.map((a) => (

        // Cada alerta utiliza su identificador de PostgreSQL.
        <div className="alert" key={a.id}>

          {/* Ícono de alerta. */}
          <span className="alert-icon">
            <Bell size={19} />
          </span>

          {/* Información de la alerta. */}
          <div>

            {/* Convertimos el tipo en un título legible. */}
            <b>
              {a.tipo.replaceAll('_', ' ')}
            </b>

            {/* Mostramos el mensaje generado por el backend. */}
            <p>{a.mensaje}</p>

            {/* Mostramos la recomendación, si existe. */}
            {a.recomendacion && (
              <p>{a.recomendacion}</p>
            )}

            

{/* Información de procedencia de la alerta. */}
<div className="alert-meta">

  <small>
    <b>Fuente:</b> {a.fuente}
  </small>

  <small>
    <b>Fecha:</b>{' '}
    {new Date(a.fechaInicio).toLocaleString('es-MX')}
  </small>

  <small>
    <b>Origen de medición:</b>{' '}
    {a.idMedicion
      ? (a.origen || 'No especificado')
      : 'No aplica'}
  </small>

</div>


          </div>

          {/* Estado actual de la alerta. */}
          <span
            className={
              'status ' +
              (a.estado === 'Activa' ? 'warn' : 'ok')
            }
          >
            {a.estado}
          </span>

        </div>
      ))}
    </div>

  </div>
)}


{pantalla==='carga'&&<div className="panel upload-panel"><div className="upload-illustration"><Upload size={36}/></div><h2>Carga de archivos de prueba</h2><p>Selecciona un CSV o JSON con los campos: idFuente, idParametro, valor, unidad, latitud, longitud y fechaHora.</p><label className="primary file-button">Elegir archivo <input type="file" accept=".csv,.json" onChange={importar} /></label><small>Los archivos CSV y JSON se envían al servidor para validar y almacenar sus mediciones en PostgreSQL.</small>{importacion&&<div className="notice">{importacion}</div>}</div>}
{pantalla==='perfil'&&<div className="panel profile"><div className="avatar"><UserCircle2 size={48}/></div><h2>Perfil de demostración</h2><p>Esta pantalla es únicamente un diseño funcional.</p><div className="profile-grid"><div><small>Usuario</small><b>Usuario de prueba</b></div><div><small>Tipo de acceso</small><b>Demostración local</b></div><div><small>Autenticación</small><b>Pendiente (JWT)</b></div><div><small>Base de datos</small><b>Pendiente (PostgreSQL)</b></div></div></div>}
<footer>Prototipo académico · Mediciones simuladas · Sin evaluación normativa de calidad del agua</footer></section></main></div>
}
