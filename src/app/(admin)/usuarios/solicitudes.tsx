
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import {
  getSolicitudesRegistro,
  aprobarSolicitudRegistro,
  rechazarSolicitudRegistro,
  SolicitudRegistro,
} from '../../../services/api';

const AZUL = '#002b45';
const VERDE = '#9eb23b';
const FONDO = '#f1f4f8';

type Filtro = 'Pendiente' | 'Aprobada' | 'Rechazada' | 'Todas';

export default function SolicitudesScreen() {
  const [solicitudes, setSolicitudes] = useState<SolicitudRegistro[]>([]);
  const [filtro, setFiltro] = useState<Filtro>('Pendiente');
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);
  const [procesandoId, setProcesandoId] = useState<number | null>(null);

  const [seleccionada, setSeleccionada] =
    useState<SolicitudRegistro | null>(null);

  const [modalRechazo, setModalRechazo] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [solicitudRechazo, setSolicitudRechazo] =
    useState<SolicitudRegistro | null>(null);

  const cargarSolicitudes = useCallback(async (silencioso = false) => {
    try {
      if (silencioso) {
        setActualizando(true);
      } else {
        setCargando(true);
      }

      const respuesta = await getSolicitudesRegistro();

      setSolicitudes(Array.isArray(respuesta) ? respuesta : []);
    } catch (error: any) {
      Alert.alert(
        'No se pudieron cargar las solicitudes',
        error?.message || 'Verifica tu conexión con el servidor.'
      );
    } finally {
      setCargando(false);
      setActualizando(false);
    }
  }, []);

  useEffect(() => {
    cargarSolicitudes();
  }, [cargarSolicitudes]);

  const conteos = useMemo(() => ({
    Pendiente: solicitudes.filter(s => s.estado === 'Pendiente').length,
    Aprobada: solicitudes.filter(s => s.estado === 'Aprobada').length,
    Rechazada: solicitudes.filter(s => s.estado === 'Rechazada').length,
    Todas: solicitudes.length,
  }), [solicitudes]);

  const solicitudesFiltradas = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();

    return solicitudes.filter(s => {
      const coincideEstado =
        filtro === 'Todas' || s.estado === filtro;

      const coincideBusqueda =
        !texto ||
        (s.nombre_completo || '').toLowerCase().includes(texto) ||
        (s.correo || '').toLowerCase().includes(texto) ||
        (s.tipo_solicitud || '').toLowerCase().includes(texto) ||
        (s.numero_control || '').toLowerCase().includes(texto);

      return coincideEstado && coincideBusqueda;
    });
  }, [solicitudes, filtro, busqueda]);

  const confirmarAprobacion = (solicitud: SolicitudRegistro) => {
    Alert.alert(
      'Aprobar solicitud',
      `¿Deseas aprobar la solicitud de ${solicitud.nombre_completo}?\n\nSe creará su cuenta con el rol correspondiente.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Aprobar',
          onPress: () => aprobar(solicitud),
        },
      ]
    );
  };

  const aprobar = async (solicitud: SolicitudRegistro) => {
    try {
      setProcesandoId(solicitud.id);

      await aprobarSolicitudRegistro(solicitud.id);

      Alert.alert(
        'Solicitud aprobada',
        `La cuenta de ${solicitud.nombre_completo} fue creada correctamente.`
      );

      setSeleccionada(null);
      await cargarSolicitudes(true);
    } catch (error: any) {
      Alert.alert(
        'No se pudo aprobar',
        error?.message || 'Ocurrió un error al aprobar la solicitud.'
      );
    } finally {
      setProcesandoId(null);
    }
  };

  const abrirRechazo = (solicitud: SolicitudRegistro) => {
    setSolicitudRechazo(solicitud);
    setMotivo('');
    setModalRechazo(true);
  };

  const confirmarRechazo = async () => {
    if (!solicitudRechazo) return;

    if (!motivo.trim()) {
      Alert.alert(
        'Motivo requerido',
        'Escribe el motivo por el que se rechaza esta solicitud.'
      );
      return;
    }

    try {
      setProcesandoId(solicitudRechazo.id);

      await rechazarSolicitudRegistro(
        solicitudRechazo.id,
        motivo.trim()
      );

      setModalRechazo(false);
      setSeleccionada(null);
      setSolicitudRechazo(null);
      setMotivo('');

      Alert.alert('Solicitud rechazada', 'La solicitud fue rechazada correctamente.');

      await cargarSolicitudes(true);
    } catch (error: any) {
      Alert.alert(
        'No se pudo rechazar',
        error?.message || 'Ocurrió un error al rechazar la solicitud.'
      );
    } finally {
      setProcesandoId(null);
    }
  };

  const fecha = (valor?: string | null) => {
    if (!valor) return 'No disponible';

    const fechaDate = new Date(valor);

    if (Number.isNaN(fechaDate.getTime())) return valor;

    return fechaDate.toLocaleDateString('es-MX', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  };

  const colorEstado = (estado: string) => {
    if (estado === 'Aprobada') return '#23845b';
    if (estado === 'Rechazada') return '#c44747';
    return '#b7791f';
  };

  const iconoTipo = (tipo: string) => {
    if (tipo === 'Estudiante') return 'school-outline';
    if (tipo === 'Docente') return 'book-outline';
    return 'people-outline';
  };

  const renderSolicitud = ({ item }: { item: SolicitudRegistro }) => {
    const esPendiente = item.estado === 'Pendiente';
    const ocupado = procesandoId === item.id;

    return (
      <View style={styles.tarjeta}>
        <View style={styles.tarjetaSuperior}>
          <View style={styles.avatar}>
            <Ionicons
              name={iconoTipo(item.tipo_solicitud) as any}
              size={25}
              color={AZUL}
            />
          </View>

          <View style={styles.datosPrincipales}>
            <Text style={styles.nombre} numberOfLines={2}>
              {item.nombre_completo}
            </Text>
            <Text style={styles.correo} numberOfLines={1}>
              {item.correo}
            </Text>
          </View>

          <View
            style={[
              styles.estado,
              { backgroundColor: `${colorEstado(item.estado)}18` },
            ]}
          >
            <Text style={[styles.estadoTexto, { color: colorEstado(item.estado) }]}>
              {item.estado}
            </Text>
          </View>
        </View>

        <View style={styles.linea} />

        <View style={styles.infoFila}>
          <Ionicons name="person-outline" size={16} color="#718096" />
          <Text style={styles.infoTexto}>{item.tipo_solicitud}</Text>
        </View>

        {item.numero_control ? (
          <View style={styles.infoFila}>
            <Ionicons name="card-outline" size={16} color="#718096" />
            <Text style={styles.infoTexto}>
              Número de control: {item.numero_control}
            </Text>
          </View>
        ) : null}

        <View style={styles.infoFila}>
          <Ionicons name="calendar-outline" size={16} color="#718096" />
          <Text style={styles.infoTexto}>
            Solicitud: {fecha(item.fecha_solicitud)}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.botonDetalles}
          onPress={() => setSeleccionada(item)}
        >
          <Text style={styles.textoBotonDetalles}>Ver detalles</Text>
          <Ionicons name="chevron-forward" size={18} color={AZUL} />
        </TouchableOpacity>

        {esPendiente && (
          <View style={styles.botonesAccion}>
            <TouchableOpacity
              style={[styles.botonAprobar, ocupado && styles.deshabilitado]}
              disabled={ocupado}
              onPress={() => confirmarAprobacion(item)}
            >
              {ocupado ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />
                  <Text style={styles.textoBotonAccion}>Aprobar</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.botonRechazar, ocupado && styles.deshabilitado]}
              disabled={ocupado}
              onPress={() => abrirRechazo(item)}
            >
              <Ionicons name="close-circle-outline" size={18} color="#fff" />
              <Text style={styles.textoBotonAccion}>Rechazar</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  const Filtros = () => {
    const opciones: Filtro[] = [
      'Pendiente',
      'Aprobada',
      'Rechazada',
      'Todas',
    ];

    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filtros}
      >
        {opciones.map(opcion => {
          const activo = filtro === opcion;

          return (
            <TouchableOpacity
              key={opcion}
              onPress={() => setFiltro(opcion)}
              style={[styles.filtroBoton, activo && styles.filtroActivo]}
            >
              <Text style={[styles.filtroTexto, activo && styles.filtroTextoActivo]}>
                {opcion}
              </Text>
              <View style={[styles.contador, activo && styles.contadorActivo]}>
                <Text style={[styles.contadorTexto, activo && styles.contadorTextoActivo]}>
                  {conteos[opcion]}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    );
  };

  return (
    <SafeAreaView style={styles.contenedor}>
      <StatusBar backgroundColor={AZUL} barStyle="light-content" />

      <View style={styles.encabezado}>
        <View style={styles.encabezadoFila}>
          <View style={styles.encabezadoIcono}>
            <Ionicons name="person-add-outline" size={25} color="#fff" />
          </View>

          <View style={{ flex: 1 }}>
            <Text style={styles.tituloEncabezado}>Solicitudes</Text>
            <Text style={styles.subtituloEncabezado}>
              Administración de registros
            </Text>
          </View>

          <TouchableOpacity
            style={styles.botonActualizar}
            onPress={() => cargarSolicitudes(true)}
          >
            <Ionicons name="refresh-outline" size={22} color="#fff" />
          </TouchableOpacity>
        </View>

        <View style={styles.resumen}>
          <View style={styles.resumenItem}>
            <Text style={styles.resumenNumero}>{conteos.Pendiente}</Text>
            <Text style={styles.resumenTexto}>Pendientes</Text>
          </View>
          <View style={styles.resumenSeparador} />
          <View style={styles.resumenItem}>
            <Text style={styles.resumenNumero}>{conteos.Aprobada}</Text>
            <Text style={styles.resumenTexto}>Aprobadas</Text>
          </View>
          <View style={styles.resumenSeparador} />
          <View style={styles.resumenItem}>
            <Text style={styles.resumenNumero}>{conteos.Rechazada}</Text>
            <Text style={styles.resumenTexto}>Rechazadas</Text>
          </View>
        </View>
      </View>

      <View style={styles.contenido}>
        <View style={styles.busqueda}>
          <Ionicons name="search-outline" size={20} color="#94a3b8" />
          <TextInput
            style={styles.inputBusqueda}
            placeholder="Buscar por nombre, correo o control..."
            placeholderTextColor="#94a3b8"
            value={busqueda}
            onChangeText={setBusqueda}
            autoCapitalize="none"
          />
          {busqueda.length > 0 && (
            <TouchableOpacity onPress={() => setBusqueda('')}>
              <Ionicons name="close-circle" size={19} color="#94a3b8" />
            </TouchableOpacity>
          )}
        </View>

        <Filtros />

        <View style={styles.tituloLista}>
          <Text style={styles.tituloSeccion}>
            {filtro === 'Todas' ? 'Todas las solicitudes' : `Solicitudes ${filtro.toLowerCase()}s`}
          </Text>
          <Text style={styles.totalLista}>
            {solicitudesFiltradas.length} registro(s)
          </Text>
        </View>

        {cargando ? (
          <View style={styles.centrado}>
            <ActivityIndicator size="large" color={AZUL} />
            <Text style={styles.textoCargando}>Cargando solicitudes...</Text>
          </View>
        ) : (
          <FlatList
            data={solicitudesFiltradas}
            keyExtractor={item => String(item.id)}
            renderItem={renderSolicitud}
            contentContainerStyle={styles.lista}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={actualizando}
                onRefresh={() => cargarSolicitudes(true)}
                colors={[AZUL]}
                tintColor={AZUL}
              />
            }
            ListEmptyComponent={
              <View style={styles.vacio}>
                <View style={styles.vacioIcono}>
                  <Ionicons name="document-text-outline" size={38} color="#94a3b8" />
                </View>
                <Text style={styles.vacioTitulo}>No hay solicitudes</Text>
                <Text style={styles.vacioTexto}>
                  {busqueda
                    ? 'No encontramos resultados para tu búsqueda.'
                    : 'No hay registros en esta categoría por el momento.'}
                </Text>
              </View>
            }
          />
        )}
      </View>

      {/* Modal de detalles */}
      <Modal
        visible={!!seleccionada}
        transparent
        animationType="slide"
        onRequestClose={() => setSeleccionada(null)}
      >
        <View style={styles.fondoModal}>
          <View style={styles.modalTarjeta}>
            <View style={styles.modalEncabezado}>
              <View>
                <Text style={styles.modalTitulo}>Detalle de solicitud</Text>
                <Text style={styles.modalSubtitulo}>Información del solicitante</Text>
              </View>
              <TouchableOpacity
                style={styles.cerrarModal}
                onPress={() => setSeleccionada(null)}
              >
                <Ionicons name="close" size={23} color={AZUL} />
              </TouchableOpacity>
            </View>

            {seleccionada && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={styles.detalleAvatar}>
                  <Ionicons
                    name={iconoTipo(seleccionada.tipo_solicitud) as any}
                    size={32}
                    color={AZUL}
                  />
                </View>

                <Text style={styles.detalleNombre}>
                  {seleccionada.nombre_completo}
                </Text>

                <View style={styles.detalleEstado}>
                  <Text style={[styles.estadoTexto, { color: colorEstado(seleccionada.estado) }]}>
                    {seleccionada.estado}
                  </Text>
                </View>

                <Text style={styles.detalleSeccion}>Datos personales</Text>
                <DetalleFila icono="mail-outline" etiqueta="Correo" valor={seleccionada.correo} />
                <DetalleFila icono="person-outline" etiqueta="Tipo de usuario" valor={seleccionada.tipo_solicitud} />
                <DetalleFila icono="calendar-outline" etiqueta="Fecha de solicitud" valor={fecha(seleccionada.fecha_solicitud)} />

                {seleccionada.tipo_solicitud === 'Estudiante' && (
                  <>
                    <Text style={styles.detalleSeccion}>Datos académicos</Text>
                    <DetalleFila
                      icono="card-outline"
                      etiqueta="Número de control"
                      valor={seleccionada.numero_control || 'No disponible'}
                    />
                    <DetalleFila
                      icono="school-outline"
                      etiqueta="Carrera"
                      valor={seleccionada.carrera || 'No disponible'}
                    />
                    <DetalleFila
                      icono="calendar-outline"
                      etiqueta="Semestre"
                      valor={seleccionada.semestre != null
                        ? String(seleccionada.semestre)
                        : seleccionada.grado_semestre || 'No disponible'}
                    />
                    <DetalleFila
                      icono="people-outline"
                      etiqueta="Grupo"
                      valor={seleccionada.grupo || 'No disponible'}
                    />
                  </>
                )}

                {seleccionada.estado === 'Rechazada' && (
                  <>
                    <Text style={styles.detalleSeccion}>Motivo del rechazo</Text>
                    <Text style={styles.motivoAnterior}>
                      {seleccionada.motivo_rechazo || 'No se especificó un motivo.'}
                    </Text>
                  </>
                )}

                {seleccionada.estado === 'Pendiente' && (
                  <View style={styles.botonesModal}>
                    <TouchableOpacity
                      style={styles.botonAprobar}
                      onPress={() => confirmarAprobacion(seleccionada)}
                    >
                      <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />
                      <Text style={styles.textoBotonAccion}>Aprobar</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.botonRechazar}
                      onPress={() => abrirRechazo(seleccionada)}
                    >
                      <Ionicons name="close-circle-outline" size={18} color="#fff" />
                      <Text style={styles.textoBotonAccion}>Rechazar</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Modal para escribir el motivo del rechazo */}
      <Modal
        visible={modalRechazo}
        transparent
        animationType="fade"
        onRequestClose={() => setModalRechazo(false)}
      >
        <View style={styles.fondoModal}>
          <View style={styles.modalRechazo}>
            <View style={styles.rechazoIcono}>
              <Ionicons name="alert-circle-outline" size={30} color="#c44747" />
            </View>

            <Text style={styles.modalTitulo}>Rechazar solicitud</Text>
            <Text style={styles.modalSubtitulo}>
              Escribe el motivo del rechazo para informar al solicitante.
            </Text>

            <TextInput
              style={styles.inputMotivo}
              placeholder="Describe el motivo..."
              placeholderTextColor="#94a3b8"
              value={motivo}
              onChangeText={setMotivo}
              multiline
              maxLength={1000}
              textAlignVertical="top"
            />

            <Text style={styles.contadorCaracteres}>
              {motivo.length}/1000 caracteres
            </Text>

            <View style={styles.botonesModal}>
              <TouchableOpacity
                style={styles.botonCancelar}
                onPress={() => setModalRechazo(false)}
              >
                <Text style={styles.textoCancelar}>Cancelar</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.botonRechazoConfirmar,
                  procesandoId !== null && styles.deshabilitado,
                ]}
                onPress={confirmarRechazo}
                disabled={procesandoId !== null}
              >
                {procesandoId !== null ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.textoBotonAccion}>Confirmar rechazo</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function DetalleFila({
  icono,
  etiqueta,
  valor,
}: {
  icono: keyof typeof Ionicons.glyphMap;
  etiqueta: string;
  valor: string;
}) {
  return (
    <View style={styles.detalleFila}>
      <Ionicons name={icono} size={19} color="#718096" />
      <View style={{ flex: 1 }}>
        <Text style={styles.detalleEtiqueta}>{etiqueta}</Text>
        <Text style={styles.detalleValor}>{valor}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    flex: 1,
    backgroundColor: FONDO,
  },
  encabezado: {
    backgroundColor: AZUL,
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'android' ? 15 : 8,
    paddingBottom: 23,
    borderBottomLeftRadius: 25,
    borderBottomRightRadius: 25,
  },
  encabezadoFila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  encabezadoIcono: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: '#ffffff20',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tituloEncabezado: {
    color: '#fff',
    fontSize: 23,
    fontWeight: '800',
  },
  subtituloEncabezado: {
    color: '#d8e1e8',
    fontSize: 12,
    marginTop: 3,
  },
  botonActualizar: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: '#ffffff20',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resumen: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    backgroundColor: '#ffffff16',
    borderRadius: 15,
    marginTop: 22,
    paddingVertical: 14,
  },
  resumenItem: {
    alignItems: 'center',
    flex: 1,
  },
  resumenNumero: {
    color: '#fff',
    fontSize: 23,
    fontWeight: '800',
  },
  resumenTexto: {
    color: '#d8e1e8',
    fontSize: 11,
    marginTop: 3,
  },
  resumenSeparador: {
    width: 1,
    height: 32,
    backgroundColor: '#ffffff35',
  },
  contenido: {
    flex: 1,
    paddingTop: 17,
  },
  busqueda: {
    height: 48,
    backgroundColor: '#fff',
    marginHorizontal: 17,
    borderRadius: 13,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: 1,
    borderColor: '#e5eaf0',
  },
  inputBusqueda: {
    flex: 1,
    color: '#1e293b',
    fontSize: 13,
  },
  filtros: {
    paddingHorizontal: 17,
    paddingVertical: 15,
    gap: 8,
  },
  filtroBoton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  filtroActivo: {
    backgroundColor: AZUL,
    borderColor: AZUL,
  },
  filtroTexto: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '700',
  },
  filtroTextoActivo: {
    color: '#fff',
  },
  contador: {
    minWidth: 21,
    height: 21,
    borderRadius: 11,
    backgroundColor: '#edf1f5',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  contadorActivo: {
    backgroundColor: '#ffffff25',
  },
  contadorTexto: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748b',
  },
  contadorTextoActivo: {
    color: '#fff',
  },
  tituloLista: {
    paddingHorizontal: 19,
    paddingBottom: 11,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tituloSeccion: {
    color: AZUL,
    fontSize: 16,
    fontWeight: '800',
  },
  totalLista: {
    color: '#94a3b8',
    fontSize: 11,
  },
  lista: {
    paddingHorizontal: 16,
    paddingBottom: 30,
  },
  tarjeta: {
    backgroundColor: '#fff',
    borderRadius: 17,
    padding: 15,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: '#e9edf2',
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
  },
  tarjetaSuperior: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 45,
    height: 45,
    borderRadius: 14,
    backgroundColor: '#edf2f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  datosPrincipales: {
    flex: 1,
  },
  nombre: {
    color: '#1e293b',
    fontSize: 14,
    fontWeight: '800',
  },
  correo: {
    color: '#718096',
    fontSize: 11,
    marginTop: 4,
  },
  estado: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 9,
  },
  estadoTexto: {
    fontSize: 10,
    fontWeight: '800',
  },
  linea: {
    height: 1,
    backgroundColor: '#edf0f4',
    marginVertical: 13,
  },
  infoFila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  infoTexto: {
    color: '#64748b',
    fontSize: 12,
  },
  botonDetalles: {
    marginTop: 5,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#f1f5f9',
    borderRadius: 10,
  },
  textoBotonDetalles: {
    color: AZUL,
    fontWeight: '800',
    fontSize: 12,
  },
  botonesAccion: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 10,
  },
  botonAprobar: {
    flex: 1,
    minHeight: 42,
    backgroundColor: '#23845b',
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  botonRechazar: {
    flex: 1,
    minHeight: 42,
    backgroundColor: '#c44747',
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  textoBotonAccion: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
  },
  deshabilitado: {
    opacity: 0.55,
  },
  centrado: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 70,
  },
  textoCargando: {
    color: '#718096',
    fontSize: 13,
    marginTop: 12,
  },
  vacio: {
    alignItems: 'center',
    paddingHorizontal: 35,
    paddingTop: 55,
  },
  vacioIcono: {
    width: 75,
    height: 75,
    borderRadius: 25,
    backgroundColor: '#e7edf3',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 15,
  },
  vacioTitulo: {
    color: AZUL,
    fontSize: 17,
    fontWeight: '800',
  },
  vacioTexto: {
    color: '#94a3b8',
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 7,
  },
  fondoModal: {
    flex: 1,
    backgroundColor: '#00000080',
    justifyContent: 'center',
    padding: 18,
  },
  modalTarjeta: {
    maxHeight: '88%',
    backgroundColor: '#fff',
    borderRadius: 22,
    padding: 20,
  },
  modalEncabezado: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },
  modalTitulo: {
    color: AZUL,
    fontSize: 19,
    fontWeight: '800',
  },
  modalSubtitulo: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 4,
    lineHeight: 18,
  },
  cerrarModal: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#edf2f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  detalleAvatar: {
    width: 65,
    height: 65,
    borderRadius: 22,
    backgroundColor: '#edf2f6',
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 5,
  },
  detalleNombre: {
    color: AZUL,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 12,
  },
  detalleEstado: {
    alignSelf: 'center',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#f1f4f8',
    marginTop: 9,
    marginBottom: 12,
  },
  detalleSeccion: {
    color: AZUL,
    fontSize: 14,
    fontWeight: '800',
    marginTop: 17,
    marginBottom: 10,
  },
  detalleFila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#edf0f4',
  },
  detalleEtiqueta: {
    color: '#94a3b8',
    fontSize: 10,
    marginBottom: 3,
  },
  detalleValor: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '600',
  },
  motivoAnterior: {
    backgroundColor: '#fff5f5',
    color: '#9b3636',
    padding: 12,
    borderRadius: 10,
    fontSize: 12,
    lineHeight: 19,
  },
  botonesModal: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 20,
    marginBottom: 5,
  },
  modalRechazo: {
    backgroundColor: '#fff',
    borderRadius: 22,
    padding: 21,
  },
  rechazoIcono: {
    width: 55,
    height: 55,
    borderRadius: 18,
    backgroundColor: '#fff0f0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  inputMotivo: {
    minHeight: 115,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 13,
    marginTop: 17,
    color: '#1e293b',
    fontSize: 13,
  },
  contadorCaracteres: {
    color: '#94a3b8',
    fontSize: 10,
    textAlign: 'right',
    marginTop: 5,
  },
  botonCancelar: {
    flex: 1,
    minHeight: 43,
    backgroundColor: '#edf1f5',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoCancelar: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '800',
  },
  botonRechazoConfirmar: {
    flex: 1.4,
    minHeight: 43,
    backgroundColor: '#c44747',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
});
