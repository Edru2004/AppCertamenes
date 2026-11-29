
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
import { useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import * as XLSX from 'xlsx-js-style';

import {
  getEvaluaciones,
  getModalidadSeleccionada,
} from '../../services/api';

type Modalidad = 'RALLY' | 'INNOVATEC';

type EquipoResultado = {
  id: number;
  nombre: string;
  promedio: number;
  evaluaciones: number;
};

type DetalleCriterio = {
  id: number;
  pregunta: string;
  promedio: number;
  maximo: number;
};

type ResultadoCategoria = {
  idEquipo: number;
  categoria: string;
  equipo: string;
  promedio: number;
  maximoCategoria: number;
  criterios: DetalleCriterio[];
};

const ANCHO_TARJETA = 285;
const ESPACIO_TARJETAS = 14;

const numero = (valor: any): number => {
  const resultado = Number(valor);
  return Number.isFinite(resultado) ? resultado : 0;
};

// Obtiene el arreglo aunque Laravel responda con data,
// data.data o directamente con un arreglo.
const obtenerLista = (respuesta: any): any[] => {
  if (Array.isArray(respuesta)) {
    return respuesta;
  }

  if (!respuesta || typeof respuesta !== 'object') {
    return [];
  }

  const posibles = [
    respuesta.data,
    respuesta.data?.data,
    respuesta.evaluaciones,
    respuesta.registros,
  ];

  for (const elemento of posibles) {
    if (Array.isArray(elemento)) {
      return elemento;
    }
  }

  return [];
};

const obtenerIdEquipo = (equipo: any): number => {
  return numero(
    equipo?.Id_equipo ??
    equipo?.id_equipo ??
    equipo?.id
  );
};

const obtenerNombreEquipo = (equipo: any): string => {
  return (
    equipo?.Nombre ??
    equipo?.nombre ??
    equipo?.nombre_equipo ??
    'Equipo sin nombre'
  );
};

const obtenerNombreCategoria = (categoria: any): string => {
  if (typeof categoria === 'string') {
    return categoria;
  }

  return (
    categoria?.Nombre ??
    categoria?.nombre ??
    categoria?.nombre_categoria ??
    ''
  );
};

// Agrupa las evaluaciones y calcula los promedios.
const procesarResultados = (evaluaciones: any[]) => {
  const equiposMap = new Map<number, {
    id: number;
    nombre: string;
    puntuaciones: number[];
  }>();

  // categoría -> equipo -> criterios evaluados
  const categoriasMap = new Map<string, Map<number, {
    idEquipo: number;
    nombreEquipo: string;
    maximoCategoria: number;
    criterios: Map<number, {
      pregunta: string;
      puntuaciones: number[];
      maximos: number[];
    }>;
  }>>();

  evaluaciones.forEach((evaluacion) => {
    const equipo = evaluacion?.equipo;
    if (!equipo) return;

    const idEquipo = obtenerIdEquipo(equipo);
    if (!idEquipo) return;
    const nombreEquipo = obtenerNombreEquipo(equipo);

    const puntuacionGeneral = Number(
      evaluacion?.Puntuaje_determinado ??
      evaluacion?.Puntaje_determinado ??
      evaluacion?.puntaje_determinado
    );

    if (Number.isFinite(puntuacionGeneral)) {
      if (!equiposMap.has(idEquipo)) {
        equiposMap.set(idEquipo, { id: idEquipo, nombre: nombreEquipo, puntuaciones: [] });
      }
      equiposMap.get(idEquipo)!.puntuaciones.push(puntuacionGeneral);
    }

    const preguntas = Array.isArray(evaluacion?.preguntas) ? evaluacion.preguntas : [];
    preguntas.forEach((pregunta: any) => {
      const rubrica = pregunta?.rubrica;
      const categoria = rubrica?.categoria;
      const nombreCategoria = obtenerNombreCategoria(categoria);
      if (!nombreCategoria) return;

      const idCategoria = numero(categoria?.Id_categoria ?? categoria?.id ?? nombreCategoria);
      const claveCategoria = `${idCategoria}-${nombreCategoria}`;
      const idRubrica = numero(rubrica?.Id_rubrica ?? pregunta?.Id_rubrica ?? pregunta?.Id_pregunta);
      const valor = numero(pregunta?.Valor ?? pregunta?.valor);
      const maximo = numero(rubrica?.Valor_Max ?? rubrica?.valor_max);
      const nombrePregunta = String(rubrica?.Pregunta ?? rubrica?.pregunta ?? 'Criterio sin nombre');

      if (!categoriasMap.has(claveCategoria)) categoriasMap.set(claveCategoria, new Map());
      const equiposCategoria = categoriasMap.get(claveCategoria)!;

      if (!equiposCategoria.has(idEquipo)) {
        equiposCategoria.set(idEquipo, {
          idEquipo,
          nombreEquipo,
          maximoCategoria: numero(categoria?.Puntuaje_Max ?? categoria?.Puntaje_Max),
          criterios: new Map(),
        });
      }

      const datosEquipo = equiposCategoria.get(idEquipo)!;
      if (!datosEquipo.criterios.has(idRubrica)) {
        datosEquipo.criterios.set(idRubrica, {
          pregunta: nombrePregunta,
          puntuaciones: [],
          maximos: [],
        });
      }
      const criterio = datosEquipo.criterios.get(idRubrica)!;
      criterio.puntuaciones.push(valor);
      if (maximo > 0) criterio.maximos.push(maximo);
    });
  });

  const equipos: EquipoResultado[] = Array.from(equiposMap.values())
    .map((equipo) => ({
      id: equipo.id,
      nombre: equipo.nombre,
      promedio: equipo.puntuaciones.reduce((a, b) => a + b, 0) / equipo.puntuaciones.length,
      evaluaciones: equipo.puntuaciones.length,
    }))
    .sort((a, b) => b.promedio - a.promedio);

  const resultadosCategoria: ResultadoCategoria[] = [];
  categoriasMap.forEach((equiposCategoria) => {
    equiposCategoria.forEach((datos) => {
      const criterios: DetalleCriterio[] = Array.from(datos.criterios.entries()).map(([id, criterio]) => ({
        id,
        pregunta: criterio.pregunta,
        promedio: criterio.puntuaciones.length
          ? criterio.puntuaciones.reduce((a, b) => a + b, 0) / criterio.puntuaciones.length
          : 0,
        maximo: criterio.maximos.length
          ? criterio.maximos.reduce((a, b) => a + b, 0) / criterio.maximos.length
          : 0,
      }));

      const promedio = criterios.reduce((total, criterio) => total + criterio.promedio, 0);
      resultadosCategoria.push({
        idEquipo: datos.idEquipo,
        categoria: Array.from(categoriasMap.entries()).find(([, equipos]) => equipos === equiposCategoria)?.[0].split('-').slice(1).join('-') ?? '',
        equipo: datos.nombreEquipo,
        promedio,
        maximoCategoria: datos.maximoCategoria || criterios.reduce((total, criterio) => total + criterio.maximo, 0),
        criterios,
      });
    });
  });

  resultadosCategoria.sort((a, b) => {
    if (a.categoria !== b.categoria) return a.categoria.localeCompare(b.categoria);
    return b.promedio - a.promedio;
  });

  return { equipos, resultadosCategoria };
};

export default function ResultadosScreen() {
  const router = useRouter();
  const scrollRef = useRef<ScrollView | null>(null);

  const [modalidad, setModalidad] = useState<Modalidad | null>(null);
  const [nombreCertamen, setNombreCertamen] = useState('');
  const [equipos, setEquipos] = useState<EquipoResultado[]>([]);
  const [resultadosCategoria, setResultadosCategoria] =
    useState<ResultadoCategoria[]>([]);

  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);
  const [indiceActivo, setIndiceActivo] = useState(0);
  const [detalleSeleccionado, setDetalleSeleccionado] = useState<ResultadoCategoria | null>(null);

  const cargarResultados = useCallback(async () => {
    try {
      setActualizando(true);

      const modalidadActual = await getModalidadSeleccionada();

      if (!modalidadActual) {
        Alert.alert(
          'Modalidad no seleccionada',
          'No se encontró una modalidad seleccionada.',
          [
            {
              text: 'Aceptar',
              onPress: () => router.replace('/(admin)/seleccion' as any),
            },
          ]
        );

        return;
      }

      setModalidad(modalidadActual);

      const nombreGuardado = await import(
        '@react-native-async-storage/async-storage'
      ).then(async (modulo) => {
        return modulo.default.getItem('nombreCertamenSeleccionado');
      });

      setNombreCertamen(nombreGuardado ?? '');

      // El servicio agrega automáticamente el filtro de modalidad.
      const respuesta = await getEvaluaciones();

      console.log(
        `EVALUACIONES DE ${modalidadActual}:`,
        JSON.stringify(respuesta, null, 2)
      );

      const evaluaciones = obtenerLista(respuesta);

      const procesados = procesarResultados(evaluaciones);

      setEquipos(procesados.equipos);
      setResultadosCategoria(procesados.resultadosCategoria);
      setIndiceActivo(0);

      if (scrollRef.current) {
        scrollRef.current.scrollTo({
          x: 0,
          animated: false,
        });
      }
    } catch (error: any) {
      console.error('Error al cargar resultados:', error);

      Alert.alert(
        'Error',
        error?.message ?? 'No se pudieron cargar los resultados.'
      );
    } finally {
      setCargando(false);
      setActualizando(false);
    }
  }, [router]);

  useEffect(() => {
    cargarResultados();
  }, [cargarResultados]);

  const cambiarTarjeta = (direccion: number) => {
    if (equipos.length === 0) return;

    const nuevoIndice = Math.max(
      0,
      Math.min(equipos.length - 1, indiceActivo + direccion)
    );

    setIndiceActivo(nuevoIndice);

    scrollRef.current?.scrollTo({
      x: nuevoIndice * (ANCHO_TARJETA + ESPACIO_TARJETAS),
      animated: true,
    });
  };

  const actualizarIndice = (evento: any) => {
    const desplazamiento = evento.nativeEvent.contentOffset.x;

    const nuevoIndice = Math.round(
      desplazamiento / (ANCHO_TARJETA + ESPACIO_TARJETAS)
    );

    setIndiceActivo(
      Math.max(0, Math.min(equipos.length - 1, nuevoIndice))
    );
  };

  const promedioGeneral =
    equipos.length > 0
      ? equipos.reduce((total, equipo) => total + equipo.promedio, 0) /
        equipos.length
      : 0;

  const categorias = Array.from(
    new Set(resultadosCategoria.map((item) => item.categoria))
  );

  const exportarExcel = async () => {
    try {
      if (resultadosCategoria.length === 0) {
        Alert.alert(
          'Sin resultados',
          'No hay resultados para exportar todavía.'
        );
        return;
      }

      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert(
          'No disponible',
          'La opción para compartir archivos no está disponible en este dispositivo.'
        );
        return;
      }

      // Cada fila representa el resultado de un equipo en una categoría.
      // Puntos = puntaje promedio de esa categoría.
      // Promedio = promedio general del equipo.
      const filas = resultadosCategoria.map((resultado) => {
        const equipo = equipos.find(
          (item) => item.id === resultado.idEquipo
        );

        return {
          'Categoría': resultado.categoria,
          'Nombre del equipo': resultado.equipo,
          'Puntos': Number(resultado.promedio.toFixed(2)),
          'Promedio': Number((equipo?.promedio ?? 0).toFixed(2)),
        };
      });

      const encabezados = [
        'Categoría',
        'Nombre del equipo',
        'Puntos',
        'Promedio',
      ];

      const hoja = XLSX.utils.json_to_sheet(filas, {
        header: encabezados,
      });

      // Agregar bordes a todas las celdas para que Excel muestre
      // la información como una tabla con líneas visibles.
      const rango = XLSX.utils.decode_range(hoja['!ref'] ?? 'A1:D1');

      for (let fila = rango.s.r; fila <= rango.e.r; fila += 1) {
        for (let columna = rango.s.c; columna <= rango.e.c; columna += 1) {
          const direccion = XLSX.utils.encode_cell({
            r: fila,
            c: columna,
          });

          if (!hoja[direccion]) {
            hoja[direccion] = { t: 's', v: '' };
          }

          hoja[direccion].s = {
            border: {
              top: { style: 'thin', color: { rgb: '808080' } },
              bottom: { style: 'thin', color: { rgb: '808080' } },
              left: { style: 'thin', color: { rgb: '808080' } },
              right: { style: 'thin', color: { rgb: '808080' } },
            },
            alignment: {
              vertical: 'center',
              horizontal: fila === 0 ? 'center' : 'left',
            },
            ...(fila === 0
              ? {
                  font: { bold: true },
                }
              : {}),
          };
        }
      }

      hoja['!cols'] = [
        { wch: 25 },
        { wch: 32 },
        { wch: 14 },
        { wch: 14 },
      ];
      hoja['!autofilter'] = { ref: hoja['!ref'] };
      hoja['!freeze'] = { xSplit: 0, ySplit: 1 };

      const libro = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(libro, hoja, 'Resultados');

      const contenidoBase64 = XLSX.write(libro, {
        type: 'base64',
        bookType: 'xlsx',
      });

      const nombreArchivo = `resultados_${modalidad ?? 'certamen'}_${Date.now()}.xlsx`;
      const rutaArchivo = `${FileSystem.cacheDirectory}${nombreArchivo}`;

      await FileSystem.writeAsStringAsync(rutaArchivo, contenidoBase64, {
        encoding: FileSystem.EncodingType.Base64,
      });

      await Sharing.shareAsync(rutaArchivo, {
        mimeType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        dialogTitle: 'Exportar resultados a Excel',
        UTI: 'com.microsoft.excel.xlsx',
      });
    } catch (error: any) {
      console.error('Error al exportar resultados a Excel:', error);
      Alert.alert(
        'Error al exportar',
        error?.message ?? 'No se pudo generar el archivo de Excel.'
      );
    }
  };

  const obtenerMedalla = (posicion: number) => {
    if (posicion === 0) return '🥇';
    if (posicion === 1) return '🥈';
    if (posicion === 2) return '🥉';
    return `${posicion + 1}`;
  };

  if (cargando) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#002b45" />
        <Text style={styles.loadingText}>
          Cargando resultados...
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* ENCABEZADO */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" size={23} color="#fff" />
        </TouchableOpacity>

        <View style={styles.headerInfo}>
          <Text style={styles.headerTitle}>
            Resultados
          </Text>

          <Text style={styles.headerSubtitle}>
            {modalidad ?? 'Sin modalidad'}
            {nombreCertamen ? ` · ${nombreCertamen}` : ''}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.refreshButton}
          onPress={cargarResultados}
          disabled={actualizando}
        >
          {actualizando ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Ionicons name="refresh-outline" size={23} color="#fff" />
          )}
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* RESUMEN GENERAL */}
        <View style={styles.summaryCard}>
          <View>
            <Text style={styles.summaryLabel}>
              PROMEDIO GENERAL
            </Text>

            <Text style={styles.summaryValue}>
              {equipos.length > 0
                ? promedioGeneral.toFixed(2)
                : '—'}
            </Text>

            <Text style={styles.summaryDescription}>
              Promedio de los equipos con calificación
            </Text>
          </View>

          <View style={styles.summaryIcon}>
            <Ionicons
              name="trophy-outline"
              size={32}
              color="#d99b20"
            />
          </View>
        </View>

        {/* CARRUSEL DE EQUIPOS */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>
              Promedio por equipo
            </Text>

            <Text style={styles.sectionSubtitle}>
              Desliza para consultar los resultados
            </Text>
          </View>

          <View style={styles.arrows}>
            <TouchableOpacity
              style={styles.arrowButton}
              onPress={() => cambiarTarjeta(-1)}
              disabled={indiceActivo === 0}
            >
              <Ionicons
                name="chevron-back"
                size={19}
                color={indiceActivo === 0 ? '#b8c1cc' : '#002b45'}
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.arrowButton}
              onPress={() => cambiarTarjeta(1)}
              disabled={indiceActivo >= equipos.length - 1}
            >
              <Ionicons
                name="chevron-forward"
                size={19}
                color={
                  indiceActivo >= equipos.length - 1
                    ? '#b8c1cc'
                    : '#002b45'
                }
              />
            </TouchableOpacity>
          </View>
        </View>

        {equipos.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons
              name="clipboard-outline"
              size={40}
              color="#94a3b8"
            />

            <Text style={styles.emptyTitle}>
              Todavía no hay resultados
            </Text>

            <Text style={styles.emptyText}>
              Cuando los jurados registren evaluaciones,
              aparecerán aquí los promedios de los equipos.
            </Text>
          </View>
        ) : (
          <>
            <ScrollView
              ref={scrollRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              snapToInterval={ANCHO_TARJETA + ESPACIO_TARJETAS}
              decelerationRate="fast"
              contentContainerStyle={styles.carouselContent}
              onMomentumScrollEnd={actualizarIndice}
              onScrollEndDrag={actualizarIndice}
            >
              {equipos.map((equipo, index) => (
                <View
                  key={equipo.id}
                  style={[
                    styles.teamCard,
                    index === indiceActivo
                      ? styles.activeTeamCard
                      : styles.inactiveTeamCard,
                  ]}
                >
                  <View style={styles.teamCardTop}>
                    <View style={styles.teamIcon}>
                      <Ionicons
                        name="people"
                        size={25}
                        color="#2563eb"
                      />
                    </View>

                    <Text style={styles.teamPosition}>
                      #{index + 1}
                    </Text>
                  </View>

                  <Text
                    style={styles.teamName}
                    numberOfLines={2}
                  >
                    {equipo.nombre}
                  </Text>

                  <Text style={styles.teamAverageLabel}>
                    PROMEDIO GENERAL
                  </Text>

                  <Text style={styles.teamAverage}>
                    {equipo.promedio.toFixed(2)}
                  </Text>

                  <View style={styles.teamFooter}>
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={16}
                      color="#059669"
                    />

                    <Text style={styles.teamFooterText}>
                      {equipo.evaluaciones}{' '}
                      {equipo.evaluaciones === 1
                        ? 'evaluación'
                        : 'evaluaciones'}
                    </Text>
                  </View>

                  {index < 3 && (
                    <TouchableOpacity
                      style={styles.detailButton}
                      activeOpacity={0.8}
                      onPress={() => {
                        const detalleEquipo = resultadosCategoria.find(
                          (resultado) => resultado.idEquipo === equipo.id
                        );

                        if (detalleEquipo) {
                          setDetalleSeleccionado(detalleEquipo);
                        } else {
                          Alert.alert(
                            'Detalle no disponible',
                            'Todavía no hay desglose de rúbrica para este equipo.'
                          );
                        }
                      }}
                    >
                      <Ionicons name="eye-outline" size={14} color="#FFFFFF" />
                      <Text style={styles.detailButtonText}>Ver detalle</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ))}
            </ScrollView>

            <View style={styles.dots}>
              {equipos.map((equipo, index) => (
                <View
                  key={equipo.id}
                  style={[
                    styles.dot,
                    indiceActivo === index && styles.activeDot,
                  ]}
                />
              ))}
            </View>
          </>
        )}

        <TouchableOpacity
          style={styles.exportButton}
          activeOpacity={0.85}
          onPress={exportarExcel}
        >
          <Ionicons name="download-outline" size={19} color="#FFFFFF" />
          <Text style={styles.exportButtonText}>Exportar resultados a Excel</Text>
        </TouchableOpacity>

        {/* RANKING POR CATEGORÍA */}
        <View style={styles.rankingHeader}>
          <Text style={styles.sectionTitle}>
            Ranking por categoría
          </Text>

          <Text style={styles.sectionSubtitle}>
            Equipos ordenados por calificación
          </Text>
        </View>

        {categorias.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons
              name="podium-outline"
              size={38}
              color="#94a3b8"
            />

            <Text style={styles.emptyTitle}>
              Sin calificaciones por categoría
            </Text>

            <Text style={styles.emptyText}>
              No se encontraron preguntas relacionadas
              con categorías de rúbrica en las evaluaciones.
            </Text>
          </View>
        ) : (
          categorias.map((categoria) => {
            const ranking = resultadosCategoria
              .filter((item) => item.categoria === categoria)
              .sort((a, b) => b.promedio - a.promedio);

            return (
              <View
                key={categoria}
                style={styles.categoryCard}
              >
                <View style={styles.categoryTitleContainer}>
                  <Ionicons
                    name="ribbon-outline"
                    size={21}
                    color="#2563eb"
                  />

                  <Text style={styles.categoryTitle}>
                    {categoria}
                  </Text>
                </View>

                <View style={styles.tableHeader}>
                  <Text style={[styles.tableHeaderText, { flex: 0.65 }]}>
                    POS.
                  </Text>

                  <Text style={[styles.tableHeaderText, { flex: 2.2 }]}>
                    EQUIPO
                  </Text>

                  <Text style={[styles.tableHeaderText, { flex: 1, textAlign: 'right' }]}>
                    PUNTAJE
                  </Text>
                </View>

                {ranking.map((item, index) => (
                  <View
                    key={`${categoria}-${item.equipo}`}
                    style={styles.rankingRow}
                  >
                    <View style={styles.positionContainer}>
                      <Text style={styles.positionText}>
                        {obtenerMedalla(index)}
                      </Text>
                    </View>

                    <Text
                      style={styles.rankingTeam}
                      numberOfLines={2}
                    >
                      {item.equipo}
                    </Text>

                    <View style={styles.rankingScoreContainer}>
                      <Text style={styles.rankingScore}>
                        {item.promedio.toFixed(2)}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            );
          })
        )}

        <View style={styles.bottomSpace} />
      </ScrollView>

      <Modal
        visible={detalleSeleccionado !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setDetalleSeleccionado(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderIcon}>
                <Ionicons name="ribbon" size={23} color="#1769AA" />
              </View>
              <View style={styles.modalHeaderInfo}>
                <Text style={styles.modalTitle}>Detalle de evaluación</Text>
                <Text style={styles.modalSubtitle} numberOfLines={2}>
                  {detalleSeleccionado?.categoria}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalClose}
                onPress={() => setDetalleSeleccionado(null)}
              >
                <Ionicons name="close" size={22} color="#475569" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.modalTeamName}>
                {detalleSeleccionado?.equipo}
              </Text>
              <Text style={styles.modalSectionLabel}>CRITERIOS DE LA RÚBRICA</Text>

              {detalleSeleccionado?.criterios.map((criterio, index) => (
                <View key={`${criterio.id}-${index}`} style={styles.criterionRow}>
                  <View style={styles.criterionInfo}>
                    <Text style={styles.criterionNumber}>CRITERIO {index + 1}</Text>
                    <Text style={styles.criterionName}>{criterio.pregunta}</Text>
                  </View>
                  <View style={styles.criterionScoreBox}>
                    <Text style={styles.criterionScore}>
                      {criterio.promedio.toFixed(2)}
                    </Text>
                    <Text style={styles.criterionMax}>
                      {criterio.maximo > 0 ? `/ ${criterio.maximo.toFixed(2)}` : 'pts'}
                    </Text>
                  </View>
                </View>
              ))}

              {(!detalleSeleccionado?.criterios.length) && (
                <Text style={styles.emptyText}>No hay criterios disponibles para esta categoría.</Text>
              )}

              <View style={styles.modalTotal}>
                <View>
                  <Text style={styles.modalTotalLabel}>PUNTAJE DE LA CATEGORÍA</Text>
                  <Text style={styles.modalTotalHint}>Promedio de las evaluaciones recibidas</Text>
                </View>
                <Text style={styles.modalTotalValue}>
                  {detalleSeleccionado?.promedio.toFixed(2)}
                  {detalleSeleccionado?.maximoCategoria
                    ? ` / ${detalleSeleccionado.maximoCategoria.toFixed(2)}`
                    : ''}
                </Text>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F3F6FC',
  },

  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F3F6FC',
  },

  loadingText: {
    marginTop: 14,
    color: '#17365D',
    fontSize: 14,
    fontWeight: '700',
  },

  header: {
    backgroundColor: '#092B49',
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 52,
    paddingHorizontal: 18,
    paddingBottom: 25,
    borderBottomLeftRadius: 25,
    borderBottomRightRadius: 25,
  },

  backButton: {
    width: 43,
    height: 43,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.13)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },

  headerInfo: {
    flex: 1,
  },

  headerTitle: {
    color: '#FFFFFF',
    fontSize: 23,
    fontWeight: '900',
    letterSpacing: 0.3,
  },

  headerSubtitle: {
    color: '#B8D2E8',
    fontSize: 12,
    marginTop: 5,
    fontWeight: '600',
  },

  refreshButton: {
    width: 43,
    height: 43,
    borderRadius: 14,
    backgroundColor: '#1769AA',
    justifyContent: 'center',
    alignItems: 'center',
  },

  scroll: {
    flex: 1,
  },

  scrollContent: {
    padding: 17,
    paddingBottom: 40,
  },

  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 23,
    padding: 21,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#E5ECF5',
    marginBottom: 28,
    elevation: 5,
    shadowColor: '#17365D',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
  },

  summaryLabel: {
    fontSize: 11,
    fontWeight: '900',
    color: '#8291A6',
    letterSpacing: 1.1,
  },

  summaryValue: {
    color: '#0B3153',
    fontSize: 39,
    fontWeight: '900',
    marginTop: 5,
  },

  summaryDescription: {
    color: '#91A0B4',
    fontSize: 11,
    marginTop: 5,
  },

  summaryIcon: {
    width: 65,
    height: 65,
    borderRadius: 21,
    backgroundColor: '#FFF4D8',
    justifyContent: 'center',
    alignItems: 'center',
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 17,
  },

  sectionTitle: {
    fontSize: 19,
    color: '#102F4D',
    fontWeight: '900',
  },

  sectionSubtitle: {
    color: '#8998AC',
    fontSize: 11,
    marginTop: 5,
    fontWeight: '500',
  },

  arrows: {
    flexDirection: 'row',
    gap: 8,
  },

  arrowButton: {
    width: 38,
    height: 38,
    backgroundColor: '#FFFFFF',
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#E1E9F3',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },

  carouselContent: {
    paddingRight: 18,
    gap: ESPACIO_TARJETAS,
    paddingVertical: 5,
  },

  teamCard: {
    width: ANCHO_TARJETA,
    minHeight: 225,
    borderRadius: 23,
    padding: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2EAF4',
    elevation: 4,
    shadowColor: '#17365D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 9,
  },

  activeTeamCard: {
    borderColor: '#2878D0',
    borderWidth: 2,
    backgroundColor: '#F8FBFF',
    elevation: 8,
    shadowOpacity: 0.13,
  },

  inactiveTeamCard: {
    opacity: 0.72,
  },

  teamCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  teamIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#E8F2FF',
    justifyContent: 'center',
    alignItems: 'center',
  },

  teamPosition: {
    color: '#2878D0',
    fontSize: 13,
    fontWeight: '900',
    backgroundColor: '#EAF3FF',
    overflow: 'hidden',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
  },

  teamName: {
    fontSize: 18,
    fontWeight: '900',
    color: '#102F4D',
    marginTop: 17,
  },

  teamAverageLabel: {
    color: '#8998AC',
    fontSize: 10,
    fontWeight: '900',
    marginTop: 17,
    letterSpacing: 1,
  },

  teamAverage: {
    color: '#1769AA',
    fontSize: 38,
    fontWeight: '900',
    marginTop: 1,
  },

  teamFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    gap: 7,
    backgroundColor: '#EAF8F1',
    alignSelf: 'flex-start',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 20,
  },

  teamFooterText: {
    color: '#16845B',
    fontSize: 11,
    fontWeight: '800',
  },

  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 30,
    gap: 7,
  },

  dot: {
    width: 8,
    height: 8,
    borderRadius: 5,
    backgroundColor: '#CCD7E5',
  },

  activeDot: {
    width: 23,
    backgroundColor: '#2878D0',
  },

  rankingHeader: {
    marginBottom: 17,
  },

  categoryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 21,
    borderWidth: 1,
    borderColor: '#E5ECF5',
    marginBottom: 17,
    padding: 17,
    elevation: 3,
    shadowColor: '#17365D',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
  },

  categoryTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 18,
    backgroundColor: '#EFF6FF',
    padding: 12,
    borderRadius: 13,
  },

  categoryTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '900',
    color: '#173B60',
  },

  tableHeader: {
    flexDirection: 'row',
    paddingVertical: 12,
    paddingHorizontal: 8,
    backgroundColor: '#F1F5FA',
    borderRadius: 10,
  },

  tableHeaderText: {
    fontSize: 9,
    fontWeight: '900',
    color: '#718198',
    letterSpacing: 0.6,
  },

  rankingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 60,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#EDF1F6',
  },

  positionContainer: {
    flex: 0.65,
    justifyContent: 'center',
  },

  positionText: {
    fontSize: 17,
    fontWeight: '900',
    color: '#475569',
  },

  rankingTeam: {
    flex: 2.2,
    fontSize: 12,
    fontWeight: '800',
    color: '#334155',
    paddingRight: 5,
  },

  rankingScore: {
    textAlign: 'right',
    fontSize: 15,
    fontWeight: '900',
    color: '#1769AA',
  },

  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 21,
    borderWidth: 1,
    borderColor: '#E5ECF5',
    padding: 28,
    alignItems: 'center',
    marginBottom: 25,
    elevation: 2,
  },

  emptyTitle: {
    color: '#263F5B',
    fontSize: 15,
    fontWeight: '900',
    marginTop: 13,
    textAlign: 'center',
  },

  emptyText: {
    color: '#8998AC',
    fontSize: 12,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 8,
  },

  rankingScoreContainer: {
    flex: 1.35,
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 6,
  },
  exportButton: {
    backgroundColor: '#047857',
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    marginTop: 8,
    marginBottom: 18,
  },
  exportButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  detailButton: {
    marginTop: 12,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#1769AA',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 9,
  },
  detailButtonText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(7, 24, 42, 0.62)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    maxHeight: '85%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    elevation: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
  },
  modalHeaderIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#E8F2FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },
  modalHeaderInfo: { flex: 1 },
  modalTitle: {
    color: '#102F4D',
    fontSize: 17,
    fontWeight: '900',
  },
  modalSubtitle: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 3,
  },
  modalClose: {
    width: 35,
    height: 35,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTeamName: {
    color: '#1769AA',
    fontSize: 16,
    fontWeight: '900',
    marginBottom: 18,
  },
  modalSectionLabel: {
    color: '#8291A6',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
    marginBottom: 9,
  },
  criterionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: '#EDF1F6',
    gap: 10,
  },
  criterionInfo: { flex: 1 },
  criterionNumber: {
    color: '#94A3B8',
    fontSize: 9,
    fontWeight: '900',
    marginBottom: 4,
  },
  criterionName: {
    color: '#334155',
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '700',
  },
  criterionScoreBox: { alignItems: 'flex-end', minWidth: 68 },
  criterionScore: {
    color: '#1769AA',
    fontSize: 17,
    fontWeight: '900',
  },
  criterionMax: { color: '#94A3B8', fontSize: 10, marginTop: 2 },
  modalTotal: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#EAF8F1',
    borderRadius: 15,
    padding: 15,
    marginTop: 18,
    marginBottom: 4,
  },
  modalTotalLabel: {
    color: '#16845B',
    fontSize: 10,
    fontWeight: '900',
  },
  modalTotalHint: { color: '#648575', fontSize: 9, marginTop: 4 },
  modalTotalValue: {
    color: '#08784F',
    fontSize: 19,
    fontWeight: '900',
  },

  bottomSpace: {
    height: 25,
  },
});
