import { Ionicons } from '@expo/vector-icons';
import { Picker } from '@react-native-picker/picker';
import { useEffect, useMemo, useState } from 'react';

import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import {
  actualizarEquipo,
  getCertamenes,
  getEquipos,
  getSalas,
} from '../../../services/api';

type Registro = Record<string, any>;

const estadoInicialResultado = {
  visible: false,
  titulo: '',
  mensaje: '',
  exito: false,
};

// Genera opciones de horario cada 5 minutos desde las 07:00 hasta las 21:00
const generarOpcionesHorario = (): string[] => {
  const opciones: string[] = [];
  for (let h = 7; h <= 21; h++) {
    for (let m = 0; m < 60; m += 5) {
      if (h === 21 && m > 0) break;
      const hh = String(h).padStart(2, '0');
      const mm = String(m).padStart(2, '0');
      opciones.push(`${hh}:${mm}`);
    }
  }
  return opciones;
};

const OPCIONES_HORARIO = generarOpcionesHorario();

const formatearHoraCorta = (hora: any): string => {
  if (!hora) return '';
  const str = String(hora).trim();
  return str.length >= 5 ? str.slice(0, 5) : str;
};

const sumarMinutos = (horaHHMM: string, minutos: number): string => {
  const [hStr, mStr] = horaHHMM.split(':');
  const totalMin = Number(hStr) * 60 + Number(mStr) + minutos;
  const h = Math.min(21, Math.floor(totalMin / 60));
  const m = h === 21 ? 0 : totalMin % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

const obtenerLista = (respuesta: any): Registro[] => {
  if (Array.isArray(respuesta)) return respuesta;
  if (Array.isArray(respuesta?.data)) return respuesta.data;
  return [];
};

const idCertamen = (item: Registro) =>
  Number(
    item.Id_certamen ??
      item.id_certamen ??
      item.Id_Certamen ??
      item.certamen?.Id_certamen ??
      item.certamen?.id_certamen ??
      item.Certamen?.Id_certamen ??
      0
  );

const tipoCertamen = (item: Registro) =>
  String(item.Tipo ?? item.Tipo_certamen ?? item.TipoCertamen ?? '')
    .trim()
    .toUpperCase();

const idSala = (item: Registro): number | null => {
  const valor = item.Id_sala ?? item.id_sala;
  return valor == null ? null : Number(valor);
};

const nombreCertamen = (item: Registro) =>
  String(item.Nombre ?? item.nombre ?? 'Certamen sin nombre');

const encargadoSala = (item: Registro) =>
  String(item?.Encargado ?? item?.encargado ?? 'Sin encargado');

const esRally = (item: Registro) => tipoCertamen(item) === 'RALLY';

export default function AsignacionEquiposScreen() {
  const [certamenes, setCertamenes] = useState<Registro[]>([]);
  const [certamenSeleccionado, setCertamenSeleccionado] = useState<number | null>(null);
  const [modalCertamenVisible, setModalCertamenVisible] = useState(false);

  const [equipos, setEquipos] = useState<Registro[]>([]);
  const [salas, setSalas] = useState<Registro[]>([]);

  // Estados del modal de asignación / horario
  const [equipoSeleccionado, setEquipoSeleccionado] = useState<number | null>(null);
  const [salaSeleccionada, setSalaSeleccionada] = useState<number | null>(null);
  const [horaInicio, setHoraInicio] = useState<string>('09:00');
  const [horaFin, setHoraFin] = useState<string>('09:20');
  const [modoEdicionHorario, setModoEdicionHorario] = useState<boolean>(false);
  const [modalVisible, setModalVisible] = useState(false);

  const [cargando, setCargando] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const [resultado, setResultado] = useState(estadoInicialResultado);
  const [equipoAQuitar, setEquipoAQuitar] = useState<Registro | null>(null);

  const certamenActual = certamenes.find(
    (item) => idCertamen(item) === certamenSeleccionado
  );

  const mostrarResultado = (titulo: string, mensaje: string, exito = false) =>
    setResultado({ visible: true, titulo, mensaje, exito });

  const cerrarResultado = () => setResultado(estadoInicialResultado);

  // =========================================================
  // AGRUPACIÓN DE EQUIPOS POR SALA Y PENDIENTES
  // =========================================================

  const equiposSinSala = useMemo(
    () => equipos.filter((eq) => idSala(eq) === null),
    [equipos]
  );

  const obtenerEquiposDeSala = (salaId: number) => {
    return equipos
      .filter((eq) => idSala(eq) === salaId)
      .sort((a, b) => {
        const hA = formatearHoraCorta(a.Hora_inicio) || '99:99';
        const hB = formatearHoraCorta(b.Hora_inicio) || '99:99';
        return hA.localeCompare(hB);
      });
  };

  // =========================================================
  // FORMATEAR ERRORES Y PREPARAR INTEGRANTES
  // =========================================================

  const formatearMensajeError = (error: any, fallback: string) => {
    const errorsObj = error?.response?.data?.errors;
    if (errorsObj && typeof errorsObj === 'object') {
      const primerCampo = Object.keys(errorsObj)[0];
      if (primerCampo && Array.isArray(errorsObj[primerCampo])) {
        return errorsObj[primerCampo][0];
      }
    }

    const raw = String(error?.response?.data?.message || error?.message || '');

    if (raw.includes('integrantes field is required')) {
      return 'El equipo no tiene integrantes registrados. Agrega al menos un integrante antes de modificarlo.';
    }
    if (raw.includes('Correo field must be a valid email')) {
      return 'Uno de los integrantes tiene un correo electrónico con formato inválido.';
    }
    if (raw.includes('exclusivas de certámenes INNOVATEC')) {
      return 'Las salas solo pueden asignarse a equipos de certámenes InnovaTecNM.';
    }
    if (raw.includes('mismo certamen')) {
      return 'La sala seleccionada no pertenece al mismo certamen que el equipo.';
    }
    if (raw.includes('Network request failed')) {
      return 'Verifica la conexión con el servidor.';
    }

    return raw || fallback;
  };

  const prepararIntegrantes = (lista: any[]) => {
    if (!Array.isArray(lista) || lista.length === 0) {
      return [
        {
          no_control: '00000000',
          Nombre: 'Integrante pendiente',
          Carrera: null,
          Rol: 'Participante',
          Sexo: null,
          Correo: null,
          Semestre: null,
        },
      ];
    }

    return lista.map((ing: any) => {
      const correoLimpio =
        typeof ing.Correo === 'string' ? ing.Correo.trim() : '';
      return {
        no_control: String(ing.no_control || '00000000'),
        Nombre: ing.Nombre || 'Sin nombre',
        Carrera: ing.Carrera || null,
        Rol: ing.Rol || 'Participante',
        Sexo: ing.Sexo || null,
        Correo: correoLimpio.includes('@') ? correoLimpio : null,
        Semestre: ing.Semestre ? Number(ing.Semestre) : null,
      };
    });
  };

  // =========================================================
  // CARGAR CERTÁMENES
  // =========================================================

  useEffect(() => {
    const iniciar = async () => {
      try {
        setCargando(true);
        const respuesta = await getCertamenes();
        const disponibles = obtenerLista(respuesta).filter(
          (item) => tipoCertamen(item) === 'INNOVATEC'
        );

        setCertamenes(disponibles);

        if (disponibles.length > 0) {
          setCertamenSeleccionado(idCertamen(disponibles[0]));
        }
      } catch (error: any) {
        mostrarResultado(
          'Error al cargar',
          formatearMensajeError(error, 'No se pudieron cargar los certámenes.'),
          false
        );
      } finally {
        setCargando(false);
      }
    };

    iniciar();
  }, []);

  // =========================================================
  // CARGAR EQUIPOS Y SALAS
  // =========================================================

  const cargarDatos = async (id: number) => {
    try {
      setCargando(true);
      const [respuestaEquipos, respuestaSalas] = await Promise.all([
        getEquipos(id),
        getSalas(id),
      ]);

      setEquipos(obtenerLista(respuestaEquipos));
      setSalas(
        obtenerLista(respuestaSalas).filter(
          (sala) => idCertamen(sala) === Number(id)
        )
      );
    } catch (error: any) {
      mostrarResultado(
        'Error al cargar',
        formatearMensajeError(error, 'No se pudieron cargar los datos.'),
        false
      );
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    if (certamenSeleccionado !== null) {
      setEquipoSeleccionado(null);
      setSalaSeleccionada(null);
      cargarDatos(certamenSeleccionado);
    } else {
      setEquipos([]);
      setSalas([]);
    }
  }, [certamenSeleccionado]);

  const seleccionarCertamen = (id: number) => {
    setModalCertamenVisible(false);
    if (id !== certamenSeleccionado) {
      setCertamenSeleccionado(id);
    }
  };

  // =========================================================
  // SUGERENCIA INTELIGENTE DE HORARIO POR SALA
  // =========================================================

  const sugerirHorarioParaSala = (salaId: number | null) => {
    if (!salaId) {
      setHoraInicio('09:00');
      setHoraFin('09:20');
      return;
    }

    const asignados = obtenerEquiposDeSala(salaId).filter((e) => e.Hora_fin);
    if (asignados.length === 0) {
      setHoraInicio('09:00');
      setHoraFin('09:20');
      return;
    }

    const ultimoFin = formatearHoraCorta(asignados[asignados.length - 1].Hora_fin);
    const inicioSugerido = OPCIONES_HORARIO.includes(ultimoFin)
      ? ultimoFin
      : '09:00';
    const finSugerido = sumarMinutos(inicioSugerido, 20);

    setHoraInicio(inicioSugerido);
    setHoraFin(finSugerido);
  };

  // =========================================================
  // ABRIR MODALES (NUEVA ASIGNACIÓN O EDITAR HORARIO)
  // =========================================================

  const abrirAsignacion = (
    salaPreseleccionada: number | null = null,
    equipoPreseleccionado: number | null = null
  ) => {
    if (equipos.length === 0) {
      mostrarResultado(
        'Sin equipos',
        'No hay equipos registrados en este certamen.',
        false
      );
      return;
    }

    if (salas.length === 0) {
      mostrarResultado(
        'Sin salas',
        'No hay salas registradas en este certamen.',
        false
      );
      return;
    }

    const salaInicial = salaPreseleccionada ?? Number(salas[0].Id_sala);
    setModoEdicionHorario(false);
    setEquipoSeleccionado(equipoPreseleccionado);
    setSalaSeleccionada(salaInicial);
    sugerirHorarioParaSala(salaInicial);
    setModalVisible(true);
  };

  const abrirEdicionHorario = (equipo: Registro) => {
    const salaActual = idSala(equipo);
    setModoEdicionHorario(true);
    setEquipoSeleccionado(Number(equipo.Id_equipo));
    setSalaSeleccionada(salaActual);

    const ini = formatearHoraCorta(equipo.Hora_inicio);
    const fin = formatearHoraCorta(equipo.Hora_fin);

    if (ini && fin) {
      setHoraInicio(ini);
      setHoraFin(fin);
    } else {
      sugerirHorarioParaSala(salaActual);
    }

    setModalVisible(true);
  };

  // =========================================================
  // GUARDAR ASIGNACIÓN Y HORARIO
  // =========================================================

  const guardarAsignacion = async () => {
    if (!equipoSeleccionado || !salaSeleccionada) {
      mostrarResultado(
        'Datos incompletos',
        'Selecciona el equipo y la sala correspondientes.',
        false
      );
      return;
    }

    if (horaFin <= horaInicio) {
      mostrarResultado(
        'Horario inválido',
        'La hora de fin debe ser posterior a la hora de inicio.',
        false
      );
      return;
    }

    const equipoObj = equipos.find(
      (e) => Number(e.Id_equipo) === Number(equipoSeleccionado)
    );
    const salaObj = salas.find(
      (s) => Number(s.Id_sala) === Number(salaSeleccionada)
    );

    if (!equipoObj) {
      mostrarResultado(
        'Equipo no encontrado',
        'No se pudo recuperar la información del equipo.',
        false
      );
      return;
    }

    try {
      setGuardando(true);

      await actualizarEquipo(Number(equipoSeleccionado), {
        Nombre: equipoObj.Nombre,
        Id_desafio: Number(equipoObj.Id_desafio),
        Id_categCertamen: Number(equipoObj.Id_categCertamen),
        Id_sala: Number(salaSeleccionada),
        Hora_inicio: horaInicio,
        Hora_fin: horaFin,
        Video: equipoObj.Video ?? null,
        Id_lider: equipoObj.Id_lider ?? null,
        integrantes: prepararIntegrantes(equipoObj.integrantes),
      });

      setModalVisible(false);
      setEquipoSeleccionado(null);
      setSalaSeleccionada(null);

      if (certamenSeleccionado !== null) {
        await cargarDatos(certamenSeleccionado);
      }

      mostrarResultado(
        modoEdicionHorario ? '¡Horario actualizado!' : '¡Sala y horario asignados!',
        `El equipo "${equipoObj.Nombre}" quedó en "${salaObj?.Nombre || 'la sala'}" de ${horaInicio} a ${horaFin}.`,
        true
      );
    } catch (error: any) {
      mostrarResultado(
        'No se pudo guardar',
        formatearMensajeError(error, 'Verifica los datos o la conexión.'),
        false
      );
    } finally {
      setGuardando(false);
    }
  };

  // =========================================================
  // QUITAR SALA Y HORARIO
  // =========================================================

  const solicitarQuitarSala = (equipo: Registro) => {
    setEquipoAQuitar(equipo);
  };

  const confirmarQuitarSala = async () => {
    if (!equipoAQuitar || guardando) return;
    const equipo = equipoAQuitar;
    setEquipoAQuitar(null);

    try {
      setGuardando(true);

      await actualizarEquipo(Number(equipo.Id_equipo), {
        Nombre: equipo.Nombre,
        Id_desafio: Number(equipo.Id_desafio),
        Id_categCertamen: Number(equipo.Id_categCertamen),
        Id_sala: null,
        Hora_inicio: null,
        Hora_fin: null,
        Video: equipo.Video ?? null,
        Id_lider: equipo.Id_lider ?? null,
        integrantes: prepararIntegrantes(equipo.integrantes),
      });

      if (certamenSeleccionado !== null) {
        await cargarDatos(certamenSeleccionado);
      }

      mostrarResultado(
        '¡Sala quitada!',
        `Se desvinculó la sala y el horario del equipo "${equipo.Nombre}".`,
        true
      );
    } catch (error: any) {
      mostrarResultado(
        'No se pudo quitar',
        formatearMensajeError(error, 'Verifica la conexión con el servidor.'),
        false
      );
    } finally {
      setGuardando(false);
    }
  };

  const nombreSala = (id: number | null) => {
    if (!id) return 'Sin sala asignada';
    return (
      salas.find((sala) => Number(sala.Id_sala) === id)?.Nombre ||
      'Sala no encontrada'
    );
  };

  // Equipos ocupados en la sala actualmente elegida dentro del modal
  const horariosOcupadosModal = useMemo(() => {
    if (!salaSeleccionada) return [];
    return obtenerEquiposDeSala(salaSeleccionada).filter(
      (eq) => Number(eq.Id_equipo) !== Number(equipoSeleccionado)
    );
  }, [salaSeleccionada, equipoSeleccionado, equipos]);

  // =========================================================
  // SELECTOR DE CERTAMEN
  // =========================================================

  const renderSelectorCertamen = () => (
    <>
      <TouchableOpacity
        activeOpacity={0.85}
        style={styles.tarjetaCertamen}
        onPress={() => setModalCertamenVisible(true)}
        disabled={certamenes.length === 0}
      >
        <View style={styles.iconoCertamen}>
          <Ionicons
            name={
              certamenActual && esRally(certamenActual)
                ? 'trophy-outline'
                : 'bulb-outline'
            }
            size={27}
            color="#087B9B"
          />
        </View>

        <View style={styles.infoCertamen}>
          <Text style={styles.nombreCertamen} numberOfLines={1}>
            {certamenActual ? nombreCertamen(certamenActual) : 'Cargando...'}
          </Text>

          <Text style={styles.tipoCertamen} numberOfLines={1}>
            {certamenActual
              ? esRally(certamenActual)
                ? 'RALLY'
                : 'INNOVATECNM'
              : ''}
          </Text>

          <Text style={styles.indicacionCertamen} numberOfLines={1}>
            Toca para cambiar de certamen
          </Text>
        </View>

        <View style={styles.flechaCertamen}>
          <Ionicons name="chevron-down" size={21} color="#FFFFFF" />
        </View>
      </TouchableOpacity>

      <Modal
        visible={modalCertamenVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalCertamenVisible(false)}
      >
        <View style={styles.fondoModalCertamen}>
          <View style={styles.modalCertamen}>
            <View style={styles.encabezadoModalCertamen}>
              <Text style={styles.tituloModalCertamen}>
                Seleccionar certamen
              </Text>

              <TouchableOpacity onPress={() => setModalCertamenVisible(false)}>
                <Ionicons name="close" size={30} color="#263449" />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.listaCertamenes}
            >
              {certamenes.map((item) => {
                const id = idCertamen(item);
                const seleccionado = id === certamenSeleccionado;
                const rally = esRally(item);

                return (
                  <TouchableOpacity
                    key={id}
                    activeOpacity={0.8}
                    style={[
                      styles.opcionCertamen,
                      seleccionado && styles.opcionCertamenActiva,
                    ]}
                    onPress={() => seleccionarCertamen(id)}
                  >
                    <Ionicons
                      name={rally ? 'trophy-outline' : 'bulb-outline'}
                      size={32}
                      color={seleccionado ? '#16834D' : '#087B9B'}
                    />

                    <View style={styles.infoOpcionCertamen}>
                      <Text
                        style={[
                          styles.nombreOpcionCertamen,
                          seleccionado && styles.textoOpcionActivo,
                        ]}
                      >
                        {nombreCertamen(item)}
                      </Text>

                      <Text
                        style={[
                          styles.tipoOpcionCertamen,
                          seleccionado && styles.textoOpcionActivo,
                        ]}
                      >
                        {rally ? 'RALLY' : 'INNOVATECNM'}
                      </Text>
                    </View>

                    {seleccionado && (
                      <Ionicons
                        name="checkmark-circle"
                        size={31}
                        color="#16834D"
                      />
                    )}
                  </TouchableOpacity>
                );
              })}

              {certamenes.length === 0 && (
                <Text style={styles.sinCertamenes}>
                  No hay certámenes InnovaTec registrados.
                </Text>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );

  // =========================================================
  // PANTALLA PRINCIPAL
  // =========================================================

  return (
    <View style={styles.contenedor}>
      <ScrollView
        contentContainerStyle={styles.contenido}
        showsVerticalScrollIndicator={false}
      >
        {/* ENCABEZADO */}
        <View style={styles.encabezadoPrincipal}>
          <View style={styles.iconoInstitucion}>
            <Ionicons name="school-outline" size={38} color="#0F766E" />
          </View>

          <Text style={styles.titulo}>Salas y horarios de evaluación</Text>
        </View>

        <Text style={styles.etiqueta}>Certamen InnovaTec</Text>
        {renderSelectorCertamen()}

        {/* BOTÓN GENERAL */}
        <TouchableOpacity
          style={styles.botonPrincipal}
          onPress={() => abrirAsignacion()}
          disabled={cargando || certamenSeleccionado === null}
        >
          <Ionicons name="time-outline" size={21} color="#FFFFFF" />
          <Text style={styles.textoBoton}>Asignar sala y horario</Text>
        </TouchableOpacity>

        {/* ENCABEZADO AGENDA POR SALAS */}
        <View style={styles.encabezado}>
          <Text style={styles.subtitulo}>Agenda por sala</Text>

          <TouchableOpacity
            onPress={() =>
              certamenSeleccionado !== null && cargarDatos(certamenSeleccionado)
            }
            disabled={cargando || certamenSeleccionado === null}
          >
            <Ionicons name="refresh" size={25} color="#2563EB" />
          </TouchableOpacity>
        </View>

        {cargando ? (
          <ActivityIndicator size="large" color="#0F766E" />
        ) : salas.length === 0 ? (
          <View style={styles.vacio}>
            <Ionicons name="business-outline" size={35} color="#64748B" />
            <Text style={styles.descripcion}>
              No hay salas registradas en este certamen.
            </Text>
          </View>
        ) : (
          salas.map((sala) => {
            const salaId = Number(sala.Id_sala);
            const equiposEnEstaSala = obtenerEquiposDeSala(salaId);

            return (
              <View key={salaId} style={styles.tarjetaSala}>
                {/* CABECERA DE LA SALA */}
                <View style={styles.cabeceraSala}>
                  <View style={styles.iconoSalaBadge}>
                    <Ionicons name="business" size={20} color="#0F766E" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.nombreSalaTitulo}>{sala.Nombre}</Text>
                    <Text style={styles.detalleSalaSubtitulo}>
                      {sala.Ubicacion || 'Sin ubicación'} · Encargado:{' '}
                      {encargadoSala(sala)}
                    </Text>
                  </View>
                  <View style={styles.contadorBadge}>
                    <Text style={styles.contadorTexto}>
                      {equiposEnEstaSala.length} eq.
                    </Text>
                  </View>
                </View>

                {/* LISTA DE EQUIPOS CON HORARIO EN ESTA SALA */}
                {equiposEnEstaSala.length === 0 ? (
                  <Text style={styles.sinEquiposSala}>
                    Sin equipos programados en esta sala.
                  </Text>
                ) : (
                  equiposEnEstaSala.map((equipo) => {
                    const ini = formatearHoraCorta(equipo.Hora_inicio);
                    const fin = formatearHoraCorta(equipo.Hora_fin);
                    const textoHorario =
                      ini && fin ? `${ini} - ${fin}` : 'Sin horario';

                    return (
                      <View
                        key={equipo.Id_equipo}
                        style={styles.filaEquipoHorario}
                      >
                        <View style={styles.badgeHorario}>
                          <Ionicons
                            name="time-outline"
                            size={14}
                            color="#087B9B"
                          />
                          <Text style={styles.textoHorario}>{textoHorario}</Text>
                        </View>

                        <Text
                          style={styles.nombreEquipoFila}
                          numberOfLines={2}
                        >
                          {equipo.Nombre || 'Equipo'}
                        </Text>

                        <View style={styles.accionesFila}>
                          <TouchableOpacity
                            style={styles.botonIconoEditar}
                            onPress={() => abrirEdicionHorario(equipo)}
                            disabled={guardando}
                          >
                            <Ionicons
                              name="create-outline"
                              size={18}
                              color="#2563EB"
                            />
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={styles.botonIconoQuitar}
                            onPress={() => solicitarQuitarSala(equipo)}
                            disabled={guardando}
                          >
                            <Ionicons
                              name="trash-outline"
                              size={18}
                              color="#DC2626"
                            />
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })
                )}

                {/* ACCIÓN RÁPIDA EN ESTA SALA */}
                <TouchableOpacity
                  style={styles.botonAgregarEnSala}
                  onPress={() => abrirAsignacion(salaId, null)}
                  disabled={guardando || equiposSinSala.length === 0}
                >
                  <Ionicons
                    name="add-circle-outline"
                    size={19}
                    color={equiposSinSala.length === 0 ? '#94A3B8' : '#0F766E'}
                  />
                  <Text
                    style={[
                      styles.textoAgregarEnSala,
                      equiposSinSala.length === 0 && { color: '#94A3B8' },
                    ]}
                  >
                    {equiposSinSala.length === 0
                      ? 'Todos los equipos tienen sala'
                      : 'Agregar equipo a esta sala'}
                  </Text>
                </TouchableOpacity>
              </View>
            );
          })
        )}

        {/* SECCIÓN DE EQUIPOS PENDIENTES SIN SALA */}
        {!cargando && equiposSinSala.length > 0 && (
          <View style={styles.seccionPendientes}>
            <Text style={styles.subtituloPendientes}>
              Equipos sin sala ({equiposSinSala.length})
            </Text>

            {equiposSinSala.map((equipo) => (
              <View key={equipo.Id_equipo} style={styles.tarjetaPendiente}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.valorTarjeta}>
                    {equipo.Nombre || 'Equipo'}
                  </Text>
                  <Text style={styles.etiquetaTarjeta}>Pendiente de sala</Text>
                </View>

                <TouchableOpacity
                  style={styles.botonAsignarRapido}
                  onPress={() =>
                    abrirAsignacion(null, Number(equipo.Id_equipo))
                  }
                >
                  <Text style={styles.textoAsignarRapido}>Asignar</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* =====================================================
          MODAL PARA ASIGNAR SALA Y HORARIO
          ===================================================== */}

      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.fondoModal}>
          <ScrollView
            contentContainerStyle={styles.scrollModal}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.modal}>
              <Text style={styles.tituloModal}>
                {modoEdicionHorario
                  ? 'Editar horario de evaluación'
                  : 'Asignar sala y horario'}
              </Text>

              {/* EQUIPO */}
              <Text style={styles.etiquetaModal}>Equipo</Text>
              <View style={styles.selector}>
                <Picker
                  enabled={!modoEdicionHorario}
                  selectedValue={equipoSeleccionado ?? ''}
                  onValueChange={(value) => {
                    setEquipoSeleccionado(
                      value === '' || value == null ? null : Number(value)
                    );
                  }}
                >
                  <Picker.Item label="Selecciona un equipo" value="" />
                  {equipos.map((equipo) => (
                    <Picker.Item
                      key={equipo.Id_equipo}
                      label={equipo.Nombre || `Equipo ${equipo.Id_equipo}`}
                      value={Number(equipo.Id_equipo)}
                    />
                  ))}
                </Picker>
              </View>

              {/* SALA */}
              <Text style={styles.etiquetaModal}>Sala</Text>
              <View style={styles.selector}>
                <Picker
                  selectedValue={salaSeleccionada ?? ''}
                  onValueChange={(value) => {
                    const nuevaSala =
                      value === '' || value == null ? null : Number(value);
                    setSalaSeleccionada(nuevaSala);
                    if (!modoEdicionHorario) {
                      sugerirHorarioParaSala(nuevaSala);
                    }
                  }}
                >
                  <Picker.Item label="Selecciona una sala" value="" />
                  {salas.map((sala) => (
                    <Picker.Item
                      key={sala.Id_sala}
                      label={`${sala.Nombre} - ${sala.Ubicacion || 'Sin ubicación'}`}
                      value={Number(sala.Id_sala)}
                    />
                  ))}
                </Picker>
              </View>

              {/* REFERENCIA DE HORARIOS OCUPADOS EN LA SALA */}
              {salaSeleccionada !== null && (
                <View style={styles.cajaOcupados}>
                  <Text style={styles.tituloOcupados}>
                    Horarios ocupados en {nombreSala(salaSeleccionada)}:
                  </Text>
                  {horariosOcupadosModal.length === 0 ? (
                    <Text style={styles.textoOcupadosVacio}>
                      Libre todo el día (ningún equipo asignado aún).
                    </Text>
                  ) : (
                    horariosOcupadosModal.map((eq) => (
                      <Text key={eq.Id_equipo} style={styles.itemOcupado}>
                        • {formatearHoraCorta(eq.Hora_inicio) || '--:--'} -{' '}
                        {formatearHoraCorta(eq.Hora_fin) || '--:--'} ({eq.Nombre})
                      </Text>
                    ))
                  )}
                </View>
              )}

              {/* SELECTORES DE HORA INICIO Y FIN */}
              <View style={styles.filaHoras}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.etiquetaModal}>Hora inicio</Text>
                  <View style={styles.selector}>
                    <Picker
                      selectedValue={horaInicio}
                      onValueChange={(val) => {
                        const nuevaInicio = String(val);
                        setHoraInicio(nuevaInicio);
                        if (horaFin <= nuevaInicio) {
                          setHoraFin(sumarMinutos(nuevaInicio, 20));
                        }
                      }}
                    >
                      {OPCIONES_HORARIO.map((h) => (
                        <Picker.Item key={`ini-${h}`} label={h} value={h} />
                      ))}
                    </Picker>
                  </View>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.etiquetaModal}>Hora fin</Text>
                  <View style={styles.selector}>
                    <Picker
                      selectedValue={horaFin}
                      onValueChange={(val) => setHoraFin(String(val))}
                    >
                      {OPCIONES_HORARIO.map((h) => (
                        <Picker.Item key={`fin-${h}`} label={h} value={h} />
                      ))}
                    </Picker>
                  </View>
                </View>
              </View>

              {/* GUARDAR */}
              <TouchableOpacity
                style={styles.botonGuardar}
                onPress={guardarAsignacion}
                disabled={guardando}
              >
                <Text style={styles.textoBoton}>
                  {guardando ? 'Guardando...' : 'Guardar asignación'}
                </Text>
              </TouchableOpacity>

              {/* CANCELAR */}
              <TouchableOpacity
                style={styles.botonCancelar}
                onPress={() => setModalVisible(false)}
                disabled={guardando}
              >
                <Text style={styles.textoCancelar}>Cancelar</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* =====================================================
          MODAL DE CONFIRMACIÓN PARA QUITAR SALA
          ===================================================== */}

      <Modal
        visible={equipoAQuitar !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setEquipoAQuitar(null)}
      >
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <View style={[styles.modalIcon, styles.errorIcon]}>
              <Ionicons name="help-circle-outline" size={30} color="#b91c1c" />
            </View>
            <Text style={styles.modalTitle}>¿Quitar sala y horario?</Text>
            <Text style={styles.modalMessage}>
              {equipoAQuitar
                ? `Equipo: ${equipoAQuitar.Nombre}\nSala actual: ${nombreSala(idSala(equipoAQuitar))}`
                : ''}
            </Text>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelButtonMsg}
                onPress={() => setEquipoAQuitar(null)}
              >
                <Text style={styles.cancelTextMsg}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmButtonMsg, styles.dangerButtonMsg, { flex: 1 }]}
                onPress={() => void confirmarQuitarSala()}
              >
                <Text style={styles.confirmTextMsg}>Quitar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* =====================================================
          MODAL DE RESULTADO
          ===================================================== */}

      <Modal
        visible={resultado.visible}
        transparent
        animationType="fade"
        onRequestClose={cerrarResultado}
      >
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <View
              style={[
                styles.modalIcon,
                resultado.exito ? styles.successIcon : styles.errorIcon,
              ]}
            >
              <Ionicons
                name={
                  resultado.exito
                    ? 'checkmark-circle-outline'
                    : 'alert-circle-outline'
                }
                size={30}
                color={resultado.exito ? '#15803d' : '#b91c1c'}
              />
            </View>
            <Text style={styles.modalTitle}>{resultado.titulo}</Text>
            <Text style={styles.modalMessage}>{resultado.mensaje}</Text>
            <TouchableOpacity
              style={styles.confirmButtonMsg}
              onPress={cerrarResultado}
            >
              <Text style={styles.confirmTextMsg}>Aceptar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// =========================================================
// ESTILOS
// =========================================================

const styles = StyleSheet.create({
  contenedor: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  contenido: {
    padding: 18,
    paddingBottom: 35,
  },
  encabezadoPrincipal: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  iconoInstitucion: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  titulo: {
    fontSize: 23,
    fontWeight: '800',
    color: '#002b45',
    textAlign: 'center',
  },
  descripcion: {
    color: '#64748B',
    marginTop: 7,
    marginBottom: 15,
    fontSize: 15,
  },
  etiqueta: {
    fontSize: 17,
    fontWeight: '700',
    color: '#263449',
    marginTop: 15,
    marginBottom: 12,
  },
  etiquetaModal: {
    fontSize: 14,
    fontWeight: '700',
    color: '#263449',
    marginTop: 8,
    marginBottom: 6,
  },
  tarjetaCertamen: {
    height: 94,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 18,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
  },
  iconoCertamen: {
    width: 46,
    height: 46,
    borderRadius: 13,
    backgroundColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 9,
  },
  infoCertamen: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  nombreCertamen: {
    fontSize: 14,
    fontWeight: '800',
    color: '#111827',
  },
  tipoCertamen: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 2,
  },
  indicacionCertamen: {
    fontSize: 9,
    fontWeight: '700',
    color: '#087B8B',
    marginTop: 3,
  },
  flechaCertamen: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#64748B',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 5,
  },
  fondoModalCertamen: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  modalCertamen: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '88%',
    backgroundColor: '#FFFFFF',
    borderRadius: 32,
    paddingHorizontal: 24,
    paddingTop: 25,
    paddingBottom: 15,
  },
  encabezadoModalCertamen: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 22,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  tituloModalCertamen: {
    fontSize: 25,
    fontWeight: '800',
    color: '#111827',
    flex: 1,
  },
  listaCertamenes: {
    paddingTop: 12,
    paddingBottom: 10,
  },
  opcionCertamen: {
    minHeight: 100,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 14,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    borderRadius: 18,
  },
  opcionCertamenActiva: {
    backgroundColor: '#E9FBF2',
    borderBottomColor: '#B7EACD',
  },
  infoOpcionCertamen: {
    flex: 1,
  },
  nombreOpcionCertamen: {
    fontSize: 19,
    fontWeight: '800',
    color: '#111827',
  },
  tipoOpcionCertamen: {
    fontSize: 16,
    color: '#64748B',
    marginTop: 6,
  },
  textoOpcionActivo: {
    color: '#16834D',
  },
  sinCertamenes: {
    padding: 25,
    textAlign: 'center',
    color: '#64748B',
    fontSize: 16,
  },
  botonPrincipal: {
    backgroundColor: '#7C9F27',
    padding: 17,
    borderRadius: 17,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    marginBottom: 25,
  },
  textoBoton: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 16,
    textAlign: 'center',
  },
  encabezado: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  subtitulo: {
    fontSize: 21,
    fontWeight: 'bold',
    color: '#1E293B',
  },
  tarjetaSala: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 20,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cabeceraSala: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    marginBottom: 10,
  },
  iconoSalaBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#CCFBF1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nombreSalaTitulo: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  detalleSalaSubtitulo: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  contadorBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  contadorTexto: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  sinEquiposSala: {
    fontSize: 13,
    color: '#94A3B8',
    fontStyle: 'italic',
    paddingVertical: 10,
    textAlign: 'center',
  },
  filaEquipoHorario: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
    gap: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  badgeHorario: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  textoHorario: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0369A1',
  },
  nombreEquipoFila: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
  accionesFila: {
    flexDirection: 'row',
    gap: 6,
  },
  botonIconoEditar: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  botonIconoQuitar: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  botonAgregarEnSala: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    marginTop: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
  },
  textoAgregarEnSala: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F766E',
  },
  seccionPendientes: {
    marginTop: 10,
  },
  subtituloPendientes: {
    fontSize: 18,
    fontWeight: '800',
    color: '#334155',
    marginBottom: 10,
  },
  tarjetaPendiente: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  botonAsignarRapido: {
    backgroundColor: '#087B9B',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  textoAsignarRapido: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  vacio: {
    backgroundColor: '#FFFFFF',
    padding: 22,
    borderRadius: 16,
    alignItems: 'center',
  },
  fondoModal: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  scrollModal: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  modal: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
  },
  tituloModal: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1E293B',
    marginBottom: 10,
  },
  selector: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    marginBottom: 8,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  cajaOcupados: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 10,
    marginVertical: 6,
  },
  tituloOcupados: {
    fontSize: 12,
    fontWeight: '800',
    color: '#334155',
    marginBottom: 4,
  },
  textoOcupadosVacio: {
    fontSize: 12,
    color: '#15803d',
  },
  itemOcupado: {
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
  },
  filaHoras: {
    flexDirection: 'row',
    gap: 10,
  },
  botonGuardar: {
    backgroundColor: '#16A34A',
    padding: 15,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 10,
  },
  botonCancelar: {
    padding: 13,
    alignItems: 'center',
    marginTop: 5,
  },
  textoCancelar: {
    color: '#64748B',
    fontWeight: '600',
    fontSize: 16,
  },
  etiquetaTarjeta: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 2,
  },
  valorTarjeta: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1E293B',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.52)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#fff',
    padding: 20,
    borderRadius: 20,
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
  },
  modalIcon: {
    alignSelf: 'center',
    marginBottom: 10,
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: '#e0f2fe',
  },
  successIcon: {
    backgroundColor: '#dcfce7',
  },
  errorIcon: {
    backgroundColor: '#fee2e2',
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
    marginBottom: 8,
  },
  modalMessage: {
    fontSize: 13,
    lineHeight: 19,
    color: '#475569',
    textAlign: 'center',
    marginBottom: 18,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
  },
  cancelButtonMsg: {
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    flex: 1,
  },
  cancelTextMsg: {
    color: '#334155',
    fontWeight: '700',
    fontSize: 14,
  },
  confirmButtonMsg: {
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#002b45',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    width: '100%',
  },
  dangerButtonMsg: {
    backgroundColor: '#dc2626',
  },
  confirmTextMsg: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 14,
  },
});