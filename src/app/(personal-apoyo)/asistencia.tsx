import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';

import {
    getAsignaciones,
    getCertamenes,
    getEquipos,
    getIntegrantes,
    getModalidadSeleccionada,
    getSalas,
    guardarAsistenciaEquipos,
    guardarModalidadSeleccionada,
    limpiarModalidadSeleccionada,
} from '../../services/api';

// ======================================================
// TIPOS
// ======================================================

type EstadoAsistencia = 'completa' | 'parcial' | 'incompleta';

type SalaItem = {
  Id_sala: number;
  Id_certamen: number;
  Nombre: string;
  Ubicacion?: string;
  Encargado?: string;
};

type IntegranteAsistencia = {
  noControl: string;
  nombre: string;
  rol: string;
  asistio: boolean;
};

type EquipoAsistencia = {
  id: number;
  nombre: string;
  certamenNombre: string;
  idSala: number | null;
  nombreSala: string;
  integrantes: IntegranteAsistencia[];
};

// ======================================================
// HELPERS DE NORMALIZACIÓN
// ======================================================

const extraerLista = (respuesta: any, claveOpcional?: string): any[] => {
  if (Array.isArray(respuesta)) return respuesta;
  if (claveOpcional && Array.isArray(respuesta?.[claveOpcional])) {
    return respuesta[claveOpcional];
  }
  if (Array.isArray(respuesta?.data)) return respuesta.data;
  if (Array.isArray(respuesta?.data?.data)) return respuesta.data.data;
  return [];
};

const formatearNombrePersona = (obj: any, fallback: string): string => {
  if (!obj) return fallback;

  const directo =
    obj?.Nombre_usuario ??
    obj?.nombre_usuario ??
    obj?.Nombre_completo ??
    obj?.nombre_completo ??
    obj?.usuario?.Nombre_completo;

  if (typeof directo === 'string' && directo.trim()) {
    return directo.trim();
  }

  const u = obj?.usuario ?? obj?.user ?? obj?.perfil ?? obj;
  const nombre = [
    u?.Nombre ?? u?.Nom ?? u?.nombre ?? obj?.Nombre ?? obj?.Nom ?? obj?.nombre ?? '',
    u?.App ?? u?.apellido_paterno ?? obj?.App ?? obj?.apellido_paterno ?? '',
    u?.Apm ?? u?.apellido_materno ?? obj?.Apm ?? obj?.apellido_materno ?? '',
  ]
    .filter(Boolean)
    .join(' ')
    .trim();

  return nombre || fallback;
};

const calcularEstadoEquipo = (
  integrantes: IntegranteAsistencia[]
): EstadoAsistencia => {
  const total = integrantes.length;
  const presentes = integrantes.filter((i) => i.asistio).length;

  if (total > 0 && presentes === total) return 'completa';
  if (presentes > 0) return 'parcial';
  return 'incompleta';
};

// ======================================================
// PANTALLA DE PASE DE ASISTENCIA
// ======================================================

export default function PaseAsistenciaScreen() {
  // Modalidad y certamen
  const [modalidad, setModalidad] = useState<'RALLY' | 'INNOVATEC'>('RALLY');
  const [certamenes, setCertamenes] = useState<any[]>([]);
  const [idCertamenActivo, setIdCertamenActivo] = useState<number | null>(null);

  // Salas oficiales (exclusivo INNOVATEC)
  const [salas, setSalas] = useState<SalaItem[]>([]);
  const [idSalaActiva, setIdSalaActiva] = useState<number | 'TODAS' | 'SIN_SALA'>(
    'TODAS'
  );

  // Datos principales
  const [equipos, setEquipos] = useState<EquipoAsistencia[]>([]);
  const [cargando, setCargando] = useState<boolean>(false);
  const [guardando, setGuardando] = useState<boolean>(false);
  const [asistenciaGuardada, setAsistenciaGuardada] = useState<boolean>(false);
  const [errorCarga, setErrorCarga] = useState<string>('');

  // Filtros visuales
  const [busqueda, setBusqueda] = useState<string>('');
  const [filtroEstado, setFiltroEstado] = useState<EstadoAsistencia | 'TODOS'>(
    'TODOS'
  );
  const [equipoExpandidoId, setEquipoExpandidoId] = useState<number | null>(
    null
  );

  // ====================================================
  // CARGAR CERTÁMENES, SALAS, EQUIPOS Y ASIGNACIONES
  // ====================================================

  const cargarDatos = useCallback(
    async (mod: 'RALLY' | 'INNOVATEC', idCertamenManual?: number | null) => {
      try {
        setCargando(true);
        setErrorCarga('');
        setAsistenciaGuardada(false);
        await guardarModalidadSeleccionada(mod);

        const coincideModalidad = (textoTipo: any): boolean => {
          const t = String(textoTipo ?? '').toUpperCase().trim();
          if (!t) return true;
          if (mod === 'RALLY') return t.includes('RALLY');
          return t.includes('INNOVATEC');
        };

        // 1. Obtener certámenes
        const respCertamenes = await getCertamenes();
        let listaCertamenes = extraerLista(respCertamenes, 'certamenes');

        if (listaCertamenes.length === 0) {
          await limpiarModalidadSeleccionada();
          const todosCert = await getCertamenes();
          await guardarModalidadSeleccionada(mod);
          listaCertamenes = extraerLista(todosCert, 'certamenes').filter(
            (c: any) =>
              coincideModalidad(c?.Tipo ?? c?.tipo ?? c?.Nombre ?? c?.nombre)
          );
        }

        setCertamenes(listaCertamenes);

        let idCert = idCertamenManual ?? null;
        if (
          idCert == null ||
          !listaCertamenes.some(
            (c) =>
              Number(c?.Id_certamen ?? c?.id_certamen ?? c?.id) ===
              Number(idCert)
          )
        ) {
          const primero = listaCertamenes[0];
          idCert = primero
            ? Number(primero?.Id_certamen ?? primero?.id_certamen ?? primero?.id)
            : null;
        }
        setIdCertamenActivo(idCert);

        const certObj = listaCertamenes.find(
          (c) =>
            Number(c?.Id_certamen ?? c?.id_certamen ?? c?.id) === Number(idCert)
        );
        const nombreCertDefault =
          certObj?.Nombre ??
          certObj?.nombre ??
          (mod === 'RALLY' ? 'RallyLatam' : 'InnovaTecNM');

        // 2. Obtener salas oficiales (solo INNOVATEC)
        let listaSalas: SalaItem[] = [];
        if (mod === 'INNOVATEC') {
          const respSalas = await getSalas(idCert).catch(() => []);
          listaSalas = extraerLista(respSalas, 'salas').map((s: any) => ({
            Id_sala: Number(s.Id_sala ?? s.id_sala ?? s.id),
            Id_certamen: Number(s.Id_certamen ?? s.id_certamen ?? idCert),
            Nombre: String(s.Nombre ?? s.nombre ?? `Sala #${s.Id_sala}`),
            Ubicacion: s.Ubicacion ?? s.ubicacion ?? '',
            Encargado: s.Encargado ?? s.encargado ?? '',
          }));
        }
        setSalas(listaSalas);

        const mapaSalasPorId = new Map<number, SalaItem>();
        listaSalas.forEach((s) => mapaSalasPorId.set(s.Id_sala, s));

        // 3. Obtener equipos + asignaciones + integrantes
        const [respEquipos, respAsignaciones, respIntegrantes] =
          await Promise.all([
            getEquipos(idCert ?? undefined).catch(() => []),
            mod === 'INNOVATEC'
              ? getAsignaciones().catch(() => [])
              : Promise.resolve([]),
            getIntegrantes().catch(() => []),
          ]);

        let listaEquipos = extraerLista(respEquipos, 'equipos');

        if (listaEquipos.length === 0) {
          const todosMod = extraerLista(await getEquipos(), 'equipos');
          listaEquipos =
            idCert != null
              ? todosMod.filter(
                  (eq: any) =>
                    Number(
                      eq?.Id_certamen ??
                        eq?.id_certamen ??
                        eq?.desafio?.Id_certamen ??
                        eq?.certamen?.Id_certamen
                    ) === Number(idCert)
                )
              : todosMod;
          if (listaEquipos.length === 0) listaEquipos = todosMod;
        }

        // Mapa de sala asignada por Id_equipo desde AsignacionController
        const listaAsignaciones = extraerLista(
          respAsignaciones,
          'asignaciones'
        );
        const mapaSalaPorEquipo = new Map<
          number,
          { idSala: number; nombreSala: string }
        >();

        listaAsignaciones.forEach((asig: any) => {
          const idEq = Number(
            asig?.Id_Equipo ?? asig?.Id_equipo ?? asig?.equipo?.Id_equipo
          );
          const idSalaAsig = Number(
            asig?.Id_sala ??
              asig?.sala?.Id_sala ??
              asig?.equipo?.Id_sala ??
              asig?.equipo?.sala?.Id_sala
          );

          if (idEq && idSalaAsig) {
            const nombreSala =
              asig?.sala?.Nombre ??
              asig?.equipo?.sala?.Nombre ??
              mapaSalasPorId.get(idSalaAsig)?.Nombre ??
              `Sala #${idSalaAsig}`;
            mapaSalaPorEquipo.set(idEq, { idSala: idSalaAsig, nombreSala });
          }
        });

        const listaIntegrantes = extraerLista(respIntegrantes, 'integrantes');

        // 4. Armar lista unificada de equipos usando no_control
        const normalizados: EquipoAsistencia[] = listaEquipos.map(
          (eq: any, idx: number) => {
            const idEq = Number(eq?.Id_equipo ?? eq?.id_equipo ?? eq?.id ?? idx);

            const idSalaDirecta = Number(
              eq?.Id_sala ?? eq?.id_sala ?? eq?.sala?.Id_sala ?? 0
            );
            const salaHeredada = mapaSalaPorEquipo.get(idEq);

            const idSalaFinal =
              idSalaDirecta > 0
                ? idSalaDirecta
                : salaHeredada?.idSala ?? null;

            const nombreSalaFinal =
              mod === 'RALLY'
                ? ''
                : idSalaFinal
                  ? eq?.sala?.Nombre ??
                    salaHeredada?.nombreSala ??
                    mapaSalasPorId.get(idSalaFinal)?.Nombre ??
                    `Sala #${idSalaFinal}`
                  : 'Sin sala asignada';

            const rawIntegrantes =
              Array.isArray(eq?.integrantes) && eq.integrantes.length > 0
                ? eq.integrantes
                : listaIntegrantes.filter(
                    (intg: any) =>
                      Number(intg?.Id_equipo ?? intg?.id_equipo) === idEq
                  );

            const integrantesMapeados: IntegranteAsistencia[] =
              rawIntegrantes.map((intg: any, iIdx: number) => ({
                noControl: String(
                  intg?.no_control ??
                    intg?.No_control ??
                    intg?.id ??
                    `${idEq}_${iIdx}`
                ).trim(),
                nombre: formatearNombrePersona(intg, `Integrante ${iIdx + 1}`),
                rol: intg?.Rol ?? intg?.rol ?? 'Integrante',
                asistio: Boolean(
                  intg?.Asistencia ?? intg?.asistio ?? intg?.presente ?? false
                ),
              }));

            return {
              id: idEq,
              nombre: eq?.Nombre ?? eq?.nombre ?? `Equipo #${idEq}`,
              certamenNombre:
                eq?.certamen?.Nombre ??
                eq?.Certamen?.Nombre ??
                nombreCertDefault,
              idSala: idSalaFinal,
              nombreSala: nombreSalaFinal,
              integrantes: integrantesMapeados,
            };
          }
        );

        setEquipos(normalizados);
      } catch (err: any) {
        console.error('Error cargando asistencia:', err);
        setErrorCarga(err?.message || 'No se pudieron cargar los equipos.');
        setEquipos([]);
      } finally {
        setCargando(false);
      }
    },
    []
  );

  useEffect(() => {
    (async () => {
      const modGuardada = await getModalidadSeleccionada();
      const inicial = modGuardada ?? 'RALLY';
      setModalidad(inicial);
      await cargarDatos(inicial);
    })();
  }, [cargarDatos]);

  // ====================================================
  // HANDLERS DE INTERFAZ
  // ====================================================

  const cambiarModalidad = async (nuevaMod: 'RALLY' | 'INNOVATEC') => {
    setModalidad(nuevaMod);
    setIdSalaActiva('TODAS');
    setFiltroEstado('TODOS');
    setEquipoExpandidoId(null);
    await cargarDatos(nuevaMod, null);
  };

  const cambiarEdicionCertamen = async (nuevoIdCert: number) => {
    setIdCertamenActivo(nuevoIdCert);
    setIdSalaActiva('TODAS');
    setEquipoExpandidoId(null);
    await cargarDatos(modalidad, nuevoIdCert);
  };

  const toggleAsistenciaIntegrante = (
    idEquipo: number,
    noControlIntegrante: string
  ) => {
    setAsistenciaGuardada(false);
    setEquipos((prev) =>
      prev.map((eq) => {
        if (eq.id !== idEquipo) return eq;
        return {
          ...eq,
          integrantes: eq.integrantes.map((intg) =>
            intg.noControl === noControlIntegrante
              ? { ...intg, asistio: !intg.asistio }
              : intg
          ),
        };
      })
    );
  };

  const marcarTodosEquipo = (idEquipo: number, marcar: boolean) => {
    setAsistenciaGuardada(false);
    setEquipos((prev) =>
      prev.map((eq) => {
        if (eq.id !== idEquipo) return eq;
        return {
          ...eq,
          integrantes: eq.integrantes.map((intg) => ({
            ...intg,
            asistio: marcar,
          })),
        };
      })
    );
  };

  const limpiarFiltros = () => {
    setBusqueda('');
    setIdSalaActiva('TODAS');
    setFiltroEstado('TODOS');
  };

  // ====================================================
  // CONTEOS Y FILTRADO
  // ====================================================

  const salaSeleccionadaObj = useMemo(() => {
    if (typeof idSalaActiva !== 'number') return null;
    return salas.find((s) => s.Id_sala === idSalaActiva) ?? null;
  }, [salas, idSalaActiva]);

  const hayEquiposSinSala = useMemo(() => {
    if (modalidad !== 'INNOVATEC') return false;
    return equipos.some((eq) => !eq.idSala);
  }, [equipos, modalidad]);

  const cumpleFiltroSala = useCallback(
    (eq: EquipoAsistencia) => {
      if (modalidad !== 'INNOVATEC' || idSalaActiva === 'TODAS') return true;
      if (idSalaActiva === 'SIN_SALA') return !eq.idSala;
      return eq.idSala === idSalaActiva;
    },
    [modalidad, idSalaActiva]
  );

  const conteos = useMemo(() => {
    let completa = 0;
    let parcial = 0;
    let incompleta = 0;

    equipos.forEach((eq) => {
      if (!cumpleFiltroSala(eq)) return;
      const est = calcularEstadoEquipo(eq.integrantes);
      if (est === 'completa') completa++;
      else if (est === 'parcial') parcial++;
      else incompleta++;
    });

    return { completa, parcial, incompleta };
  }, [equipos, cumpleFiltroSala]);

  const equiposFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();

    return equipos.filter((eq) => {
      if (!cumpleFiltroSala(eq)) return false;

      const estado = calcularEstadoEquipo(eq.integrantes);
      if (filtroEstado !== 'TODOS' && estado !== filtroEstado) {
        return false;
      }

      if (q) {
        const coincideEquipo = eq.nombre.toLowerCase().includes(q);
        const coincideIntegrante = eq.integrantes.some(
          (i) =>
            i.nombre.toLowerCase().includes(q) ||
            i.noControl.toLowerCase().includes(q)
        );
        if (!coincideEquipo && !coincideIntegrante) return false;
      }

      return true;
    });
  }, [equipos, cumpleFiltroSala, filtroEstado, busqueda]);

  // ====================================================
  // GUARDAR ASISTENCIA EN LARAVEL
  // ====================================================

  const guardarAsistencia = async () => {
    try {
      setGuardando(true);
      setAsistenciaGuardada(false);

      const payload = {
        id_certamen: idCertamenActivo,
        modalidad,
        id_sala:
          modalidad === 'INNOVATEC' && typeof idSalaActiva === 'number'
            ? idSalaActiva
            : null,
        equipos: equiposFiltrados.map((eq) => ({
          id_equipo: eq.id,
          id_sala: eq.idSala,
          estado: calcularEstadoEquipo(eq.integrantes),
          integrantes: eq.integrantes.map((i) => ({
            no_control: i.noControl,
            asistencia: i.asistio ? 1 : 0,
          })),
        })),
      };

      await guardarAsistenciaEquipos(payload);
      setAsistenciaGuardada(true);
    } catch (error: any) {
      Alert.alert(
        'Error al guardar',
        error?.message || 'No se pudo guardar la asistencia en el servidor.'
      );
    } finally {
      setGuardando(false);
    }
  };

  // ====================================================
  // RENDERIZADO
  // ====================================================

  return (
    <View style={styles.contenedor}>
      <ScrollView
        contentContainerStyle={styles.contenido}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.subtituloSuperior}>
          Confirma la presencia de los equipos e integrantes registrados.
        </Text>

        {/* AVISO INFORMATIVO ESTILO JURADO */}
        <View style={styles.infoBanner}>
          <View style={styles.infoBannerIcon}>
            <Ionicons name="ribbon-outline" size={21} color="#FFFFFF" />
          </View>
          <View style={styles.infoBannerContent}>
            <Text style={styles.infoBannerTitle}>
              Validación para constancias
            </Text>
            <Text style={styles.infoBannerText}>
              Únicamente los integrantes marcados como presentes estarán
              habilitados para recibir constancia de participación.
            </Text>
          </View>
        </View>

        {/* 1. BUSCADOR */}
        <View style={styles.buscadorBox}>
          <Ionicons name="search-outline" size={18} color="#64748B" />
          <TextInput
            style={styles.buscadorInput}
            value={busqueda}
            onChangeText={setBusqueda}
            placeholder="Buscar equipo, integrante o no. de control..."
            placeholderTextColor="#94A3B8"
          />
          {busqueda.length > 0 && (
            <TouchableOpacity onPress={() => setBusqueda('')}>
              <Ionicons name="close-circle" size={18} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>

        {/* 2. SELECTOR DE CERTAMEN (RALLY / INNOVATECNM) */}
        <Text style={styles.labelSeccion}>Por certamen</Text>
        <View style={styles.tabsCertamen}>
          {(
            [
              { key: 'RALLY', label: 'Rally', icon: 'trophy-outline' },
              { key: 'INNOVATEC', label: 'InnovaTecNM', icon: 'bulb-outline' },
            ] as const
          ).map((item) => {
            const activo = modalidad === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                style={[styles.tabBtn, activo && styles.tabBtnActivo]}
                onPress={() => void cambiarModalidad(item.key)}
              >
                <Ionicons
                  name={item.icon}
                  size={17}
                  color={activo ? '#FFFFFF' : '#334155'}
                />
                <Text style={[styles.tabTexto, activo && styles.tabTextoActivo]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* CHIPS DE EDICIONES SI HAY MÁS DE UN CERTAMEN */}
        {certamenes.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsScroll}
          >
            {certamenes.map((c) => {
              const idC = Number(c?.Id_certamen ?? c?.id_certamen ?? c?.id);
              const activo = idC === Number(idCertamenActivo);
              return (
                <TouchableOpacity
                  key={idC}
                  style={[styles.chipFiltro, activo && styles.chipFiltroActivo]}
                  onPress={() => void cambiarEdicionCertamen(idC)}
                >
                  <Text
                    style={[
                      styles.chipFiltroTexto,
                      activo && styles.chipFiltroTextoActivo,
                    ]}
                  >
                    {c?.Nombre ?? c?.nombre ?? `Certamen #${idC}`}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        {/* 3. SALAS DE INNOVATECNM (DESDE SalaController) */}
        {modalidad === 'INNOVATEC' && (
          <View style={styles.bloqueSalas}>
            <View style={styles.headerSalas}>
              <Ionicons name="business-outline" size={16} color="#087B8B" />
              <Text style={styles.labelSeccionInline}>
                Salas de exposición ({salas.length})
              </Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsScroll}
            >
              <TouchableOpacity
                style={[
                  styles.chipSala,
                  idSalaActiva === 'TODAS' && styles.chipSalaActivo,
                ]}
                onPress={() => setIdSalaActiva('TODAS')}
              >
                <Text
                  style={[
                    styles.chipSalaTexto,
                    idSalaActiva === 'TODAS' && styles.chipSalaTextoActivo,
                  ]}
                >
                  Todas ({equipos.length})
                </Text>
              </TouchableOpacity>

              {salas.map((sala) => {
                const activa = idSalaActiva === sala.Id_sala;
                const cantEnSala = equipos.filter(
                  (e) => e.idSala === sala.Id_sala
                ).length;

                return (
                  <TouchableOpacity
                    key={sala.Id_sala}
                    style={[styles.chipSala, activa && styles.chipSalaActivo]}
                    onPress={() => setIdSalaActiva(sala.Id_sala)}
                  >
                    <Text
                      style={[
                        styles.chipSalaTexto,
                        activa && styles.chipSalaTextoActivo,
                      ]}
                    >
                      {sala.Nombre} ({cantEnSala})
                    </Text>
                  </TouchableOpacity>
                );
              })}

              {hayEquiposSinSala && (
                <TouchableOpacity
                  style={[
                    styles.chipSala,
                    idSalaActiva === 'SIN_SALA' && styles.chipSalaActivo,
                  ]}
                  onPress={() => setIdSalaActiva('SIN_SALA')}
                >
                  <Text
                    style={[
                      styles.chipSalaTexto,
                      idSalaActiva === 'SIN_SALA' && styles.chipSalaTextoActivo,
                    ]}
                  >
                    Sin sala ({equipos.filter((e) => !e.idSala).length})
                  </Text>
                </TouchableOpacity>
              )}
            </ScrollView>

            {salaSeleccionadaObj && (
              <View style={styles.infoSalaBox}>
                {salaSeleccionadaObj.Ubicacion ? (
                  <Text style={styles.infoSalaTexto}>
                    <Text style={styles.infoSalaBold}>Ubicación: </Text>
                    {salaSeleccionadaObj.Ubicacion}
                  </Text>
                ) : null}
                {salaSeleccionadaObj.Encargado ? (
                  <Text style={styles.infoSalaTexto}>
                    <Text style={styles.infoSalaBold}>Encargado: </Text>
                    {salaSeleccionadaObj.Encargado}
                  </Text>
                ) : null}
              </View>
            )}
          </View>
        )}

        {/* 4. FILTROS POR SEMÁFORO DE ASISTENCIA */}
        <View style={styles.grupoSemaforo}>
          {(
            [
              {
                key: 'completa',
                label: 'Asistencia completa',
                color: '#22C55E',
                count: conteos.completa,
              },
              {
                key: 'parcial',
                label: 'Asistencia parcial',
                color: '#EAB308',
                count: conteos.parcial,
              },
              {
                key: 'incompleta',
                label: 'Asistencia incompleta',
                color: '#EF4444',
                count: conteos.incompleta,
              },
            ] as const
          ).map((item) => {
            const seleccionado = filtroEstado === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                style={[
                  styles.cardFiltroEstado,
                  seleccionado && styles.cardFiltroEstadoActivo,
                ]}
                activeOpacity={0.8}
                onPress={() =>
                  setFiltroEstado(seleccionado ? 'TODOS' : item.key)
                }
              >
                <View style={styles.filtroEstadoIzq}>
                  <View
                    style={[
                      styles.puntoEstado,
                      { backgroundColor: item.color },
                    ]}
                  />
                  <Text style={styles.textoFiltroEstado}>{item.label}</Text>
                </View>

                <View style={styles.filtroEstadoDer}>
                  <Text style={styles.contadorEstado}>{item.count}</Text>
                  <View
                    style={[
                      styles.radioCirculo,
                      seleccionado && styles.radioCirculoActivo,
                    ]}
                  >
                    {seleccionado && <View style={styles.radioPuntoInterno} />}
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* 5. LISTA DE EQUIPOS */}
        <View style={styles.headerListaEquipos}>
          <Text style={styles.labelSeccion}>
            Lista de equipos ({equiposFiltrados.length})
          </Text>
          {(busqueda !== '' ||
            filtroEstado !== 'TODOS' ||
            idSalaActiva !== 'TODAS') && (
            <TouchableOpacity onPress={limpiarFiltros}>
              <Text style={styles.linkLimpiar}>Limpiar filtros</Text>
            </TouchableOpacity>
          )}
        </View>

        {cargando ? (
          <View style={styles.estadoCentro}>
            <ActivityIndicator size="large" color="#087B8B" />
            <Text style={styles.textoEstadoCentro}>
              Cargando equipos registrados...
            </Text>
          </View>
        ) : errorCarga ? (
          <View style={styles.estadoCentro}>
            <Ionicons name="alert-circle-outline" size={32} color="#DC2626" />
            <Text style={[styles.textoEstadoCentro, { color: '#DC2626' }]}>
              {errorCarga}
            </Text>
          </View>
        ) : equiposFiltrados.length === 0 ? (
          <View style={styles.estadoCentro}>
            <Ionicons name="people-outline" size={34} color="#94A3B8" />
            <Text style={styles.textoEstadoCentro}>
              No hay equipos registrados para este filtro.
            </Text>
          </View>
        ) : (
          <View style={styles.listaEquipos}>
            {equiposFiltrados.map((eq) => {
              const expandido = equipoExpandidoId === eq.id;
              const estado = calcularEstadoEquipo(eq.integrantes);
              const presentes = eq.integrantes.filter((i) => i.asistio).length;
              const total = eq.integrantes.length;

              const colorPunto =
                estado === 'completa'
                  ? '#22C55E'
                  : estado === 'parcial'
                    ? '#EAB308'
                    : '#EF4444';

              return (
                <View key={eq.id} style={styles.cardEquipo}>
                  <TouchableOpacity
                    style={styles.cardEquipoHeader}
                    activeOpacity={0.8}
                    onPress={() =>
                      setEquipoExpandidoId(expandido ? null : eq.id)
                    }
                  >
                    <View
                      style={[
                        styles.puntoEstado,
                        { backgroundColor: colorPunto },
                      ]}
                    />

                    <View style={{ flex: 1 }}>
                      <Text style={styles.nombreEquipo} numberOfLines={1}>
                        {eq.nombre}
                      </Text>
                      <Text style={styles.metaEquipo} numberOfLines={1}>
                        {modalidad === 'INNOVATEC'
                          ? `${eq.nombreSala} · ${eq.certamenNombre}`
                          : eq.certamenNombre}
                      </Text>
                    </View>

                    <View style={styles.badgeConteo}>
                      <Text style={styles.textoConteo}>
                        {presentes}/{total}
                      </Text>
                    </View>

                    <Ionicons
                      name={expandido ? 'chevron-up' : 'chevron-down'}
                      size={20}
                      color="#475569"
                    />
                  </TouchableOpacity>

                  {expandido && (
                    <View style={styles.cardEquipoBody}>
                      {eq.integrantes.length === 0 ? (
                        <Text style={styles.textoSinIntegrantes}>
                          Este equipo no tiene integrantes registrados.
                        </Text>
                      ) : (
                        <>
                          <View style={styles.barraAccionEquipo}>
                            <Text style={styles.tituloIntegrantes}>
                              Integrantes del equipo
                            </Text>
                            <TouchableOpacity
                              onPress={() =>
                                marcarTodosEquipo(eq.id, presentes < total)
                              }
                            >
                              <Text style={styles.linkMarcarTodos}>
                                {presentes < total
                                  ? 'Marcar todos'
                                  : 'Desmarcar todos'}
                              </Text>
                            </TouchableOpacity>
                          </View>

                          {eq.integrantes.map((intg, idx) => (
                            <TouchableOpacity
                              key={`${eq.id}_${intg.noControl}_${idx}`}
                              style={styles.filaIntegrante}
                              activeOpacity={0.7}
                              onPress={() =>
                                toggleAsistenciaIntegrante(eq.id, intg.noControl)
                              }
                            >
                              <View style={{ flex: 1, paddingRight: 10 }}>
                                <Text style={styles.nombreIntegrante}>
                                  {idx + 1}. {intg.nombre}
                                </Text>
                                <Text style={styles.rolIntegrante}>
                                  {intg.rol} · {intg.noControl}
                                </Text>
                              </View>

                              <View
                                style={[
                                  styles.checkbox,
                                  intg.asistio && styles.checkboxActivo,
                                ]}
                              >
                                {intg.asistio && (
                                  <Ionicons
                                    name="checkmark"
                                    size={16}
                                    color="#FFFFFF"
                                  />
                                )}
                              </View>
                            </TouchableOpacity>
                          ))}
                        </>
                      )}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}

        {/* BANNER VERDE DE CONFIRMACIÓN ESTILO JURADO */}
        {asistenciaGuardada && (
          <View style={styles.completedBanner}>
            <View style={styles.completedIcon}>
              <Ionicons name="checkmark-done" size={22} color="#FFFFFF" />
            </View>

            <View style={styles.completedContent}>
              <Text style={styles.completedTitle}>Asistencia guardada</Text>
              <Text style={styles.completedText}>
                Solo los integrantes marcados como presentes aparecerán
                disponibles para generar constancias.
              </Text>
            </View>
          </View>
        )}

        {/* 6. BOTONES INFERIORES */}
        <View style={styles.accionesInferiores}>
          <TouchableOpacity
            style={styles.botonGuardar}
            onPress={guardarAsistencia}
            disabled={guardando || cargando}
            activeOpacity={0.85}
          >
            {guardando ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons
                  name="checkmark-done-outline"
                  size={20}
                  color="#FFFFFF"
                />
                <Text style={styles.textoBotonInferior}>
                  Guardar asistencia
                </Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.botonLimpiar}
            onPress={limpiarFiltros}
            activeOpacity={0.85}
          >
            <Ionicons name="refresh-outline" size={19} color="#FFFFFF" />
            <Text style={styles.textoBotonInferior}>Limpiar filtros</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

// ======================================================
// ESTILOS
// ======================================================

const styles = StyleSheet.create({
  contenedor: {
    flex: 1,
    backgroundColor: '#F4F7FA',
  },
  contenido: {
    padding: 16,
    paddingBottom: 45,
  },
  subtituloSuperior: {
    fontSize: 13,
    color: '#475569',
    marginBottom: 12,
    lineHeight: 18,
  },
  infoBanner: {
    backgroundColor: '#F0F9FF',
    borderWidth: 1,
    borderColor: '#BAE6FD',
    borderRadius: 17,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  infoBannerIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#0879AD',
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoBannerContent: {
    flex: 1,
    marginLeft: 11,
  },
  infoBannerTitle: {
    color: '#063B52',
    fontSize: 13,
    fontWeight: '900',
  },
  infoBannerText: {
    color: '#0369A1',
    fontSize: 11,
    lineHeight: 16,
    marginTop: 2,
  },
  completedBanner: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 17,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 18,
  },
  completedIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: '#059669',
    justifyContent: 'center',
    alignItems: 'center',
  },
  completedContent: {
    flex: 1,
    marginLeft: 12,
  },
  completedTitle: {
    color: '#065F46',
    fontSize: 14,
    fontWeight: '900',
  },
  completedText: {
    color: '#047857',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  buscadorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    gap: 8,
    marginBottom: 14,
  },
  buscadorInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
  },
  labelSeccion: {
    fontSize: 14,
    fontWeight: '800',
    color: '#002B45',
    marginBottom: 8,
  },
  labelSeccionInline: {
    fontSize: 13,
    fontWeight: '800',
    color: '#002B45',
  },
  tabsCertamen: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 12,
    padding: 4,
    marginBottom: 10,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 9,
    gap: 6,
  },
  tabBtnActivo: {
    backgroundColor: '#002B45',
  },
  tabTexto: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  tabTextoActivo: {
    color: '#FFFFFF',
  },
  chipsScroll: {
    gap: 8,
    paddingBottom: 4,
  },
  chipFiltro: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    marginBottom: 8,
  },
  chipFiltroActivo: {
    backgroundColor: '#087B8B',
    borderColor: '#087B8B',
  },
  chipFiltroTexto: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  chipFiltroTextoActivo: {
    color: '#FFFFFF',
  },
  bloqueSalas: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  headerSalas: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  chipSala: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  chipSalaActivo: {
    backgroundColor: '#087B8B',
    borderColor: '#087B8B',
  },
  chipSalaTexto: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  chipSalaTextoActivo: {
    color: '#FFFFFF',
  },
  infoSalaBox: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 2,
  },
  infoSalaTexto: {
    fontSize: 12,
    color: '#475569',
  },
  infoSalaBold: {
    fontWeight: '700',
    color: '#002B45',
  },
  grupoSemaforo: {
    gap: 8,
    marginBottom: 16,
  },
  cardFiltroEstado: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardFiltroEstadoActivo: {
    borderColor: '#087B8B',
    backgroundColor: '#F0FDFA',
  },
  filtroEstadoIzq: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  puntoEstado: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  textoFiltroEstado: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  filtroEstadoDer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  contadorEstado: {
    fontSize: 12,
    fontWeight: '800',
    color: '#64748B',
  },
  radioCirculo: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioCirculoActivo: {
    backgroundColor: '#087B8B',
  },
  radioPuntoInterno: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
  },
  headerListaEquipos: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  linkLimpiar: {
    fontSize: 12,
    fontWeight: '700',
    color: '#087B8B',
  },
  estadoCentro: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 28,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  textoEstadoCentro: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
  },
  listaEquipos: {
    gap: 10,
  },
  cardEquipo: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  cardEquipoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 10,
  },
  nombreEquipo: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  metaEquipo: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  badgeConteo: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  textoConteo: {
    fontSize: 12,
    fontWeight: '800',
    color: '#002B45',
  },
  cardEquipoBody: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  barraAccionEquipo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  tituloIntegrantes: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    textTransform: 'uppercase',
  },
  linkMarcarTodos: {
    fontSize: 12,
    fontWeight: '700',
    color: '#087B8B',
  },
  textoSinIntegrantes: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    paddingVertical: 8,
  },
  filaIntegrante: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  nombreIntegrante: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  rolIntegrante: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#94A3B8',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActivo: {
    backgroundColor: '#087B8B',
    borderColor: '#087B8B',
  },
  accionesInferiores: {
    gap: 10,
    marginTop: 20,
  },
  botonGuardar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#82A323',
    minHeight: 50,
    borderRadius: 13,
    gap: 8,
  },
  botonLimpiar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4F63AC',
    minHeight: 48,
    borderRadius: 13,
    gap: 8,
  },
  textoBotonInferior: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
});