import { Ionicons } from '@expo/vector-icons';
import { Picker } from '@react-native-picker/picker';
import { useEffect, useState } from 'react';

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

import {
  actualizarJurado,
  getCertamenes,
  getJurados,
  getSalas,
} from '../../../services/api';

type Registro = Record<string, any>;

const obtenerLista = (respuesta: any): Registro[] => {
  if (Array.isArray(respuesta)) return respuesta;
  if (Array.isArray(respuesta?.data)) return respuesta.data;
  return [];
};

const idCertamen = (item: Registro): number =>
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
  String(
    item.Tipo ??
      item.Tipo_certamen ??
      item.TipoCertamen ??
      ''
  )
    .trim()
    .toUpperCase();

const idSala = (item: Registro): number | null => {
  const valor = item.Id_sala ?? item.id_sala;
  return valor == null ? null : Number(valor);
};

const nombreCertamen = (item: Registro) =>
  String(item.Nombre ?? item.nombre ?? 'Certamen sin nombre');

const nombreCompletoJurado = (jurado: Registro) => {
  const usuario = jurado.usuario ?? jurado.Usuario ?? jurado.persona ?? {};

  const nombre =
    jurado.Nombre ?? jurado.nombre ??
    usuario.Nombre ?? usuario.nombre ??
    jurado.Nombre_usuario ?? jurado.nombre_usuario ?? '';

  const apellidoPaterno =
    jurado.Apellido_paterno ?? jurado.ApellidoPaterno ??
    jurado.apellido_paterno ?? usuario.Apellido_paterno ??
    usuario.ApellidoPaterno ?? usuario.apellido_paterno ?? '';

  const apellidoMaterno =
    jurado.Apellido_materno ?? jurado.ApellidoMaterno ??
    jurado.apellido_materno ?? usuario.Apellido_materno ??
    usuario.ApellidoMaterno ?? usuario.apellido_materno ?? '';

  return [nombre, apellidoPaterno, apellidoMaterno]
    .map((parte) => String(parte ?? '').trim())
    .filter(Boolean)
    .join(' ') || 'Jurado sin nombre';
};

const nombreEncargadoSala = (sala: Registro | undefined) => {
  if (!sala) return 'No disponible';
  const encargado =
    sala.encargado ?? sala.Encargado ?? sala.responsable ??
    sala.Responsable ?? sala.nombre_encargado ?? sala.Nombre_encargado;

  if (typeof encargado === 'string') return encargado;
  if (encargado && typeof encargado === 'object') {
    return [
      encargado.Nombre ?? encargado.nombre,
      encargado.Apellido_paterno ?? encargado.apellido_paterno,
      encargado.Apellido_materno ?? encargado.apellido_materno,
    ].filter(Boolean).join(' ') || 'No disponible';
  }

  return 'No disponible';
};

const esRally = (item: Registro) =>
  tipoCertamen(item) === 'RALLY';

export default function AsignacionJuradosScreen() {
  const [certamenes, setCertamenes] = useState<Registro[]>([]);
  const [certamenSeleccionado, setCertamenSeleccionado] =
    useState<number | null>(null);

  const [modalCertamenVisible, setModalCertamenVisible] =
    useState(false);

  const [jurados, setJurados] = useState<Registro[]>([]);
  const [salas, setSalas] = useState<Registro[]>([]);

  const [juradoSeleccionado, setJuradoSeleccionado] =
    useState<number | null>(null);

  const [salaSeleccionada, setSalaSeleccionada] =
    useState<number | null>(null);

  const [modalVisible, setModalVisible] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const certamenActual = certamenes.find(
    (item) => idCertamen(item) === certamenSeleccionado
  );

  // =========================================================
  // CARGAR CERTÁMENES INNOVATEC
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
          setCertamenSeleccionado(
            idCertamen(disponibles[0])
          );
        }
      } catch (error: any) {
        Alert.alert(
          'Error',
          error?.message ||
            'No se pudieron cargar los certámenes.'
        );
      } finally {
        setCargando(false);
      }
    };

    iniciar();
  }, []);

  // =========================================================
  // CARGAR JURADOS Y SALAS
  // =========================================================

  const cargarDatos = async (id: number) => {
    try {
      setCargando(true);

      const [
        respuestaJurados,
        respuestaSalas,
      ] = await Promise.all([
        getJurados(),
        getSalas(id),
      ]);

      const listaJurados =
        obtenerLista(respuestaJurados);

      const listaSalas =
        obtenerLista(respuestaSalas);

      const juradosFiltrados =
        listaJurados.filter(
          (jurado) =>
            idCertamen(jurado) === Number(id)
        );

      const salasFiltradas =
        listaSalas.filter(
          (sala) =>
            idCertamen(sala) === Number(id)
        );

      setJurados(juradosFiltrados);
      setSalas(salasFiltradas);
    } catch (error: any) {
      Alert.alert(
        'Error',
        error?.message ||
          'No se pudieron cargar los datos.'
      );
    } finally {
      setCargando(false);
    }
  };

  // =========================================================
  // CUANDO CAMBIA EL CERTAMEN
  // =========================================================

  useEffect(() => {
    if (certamenSeleccionado !== null) {
      setJuradoSeleccionado(null);
      setSalaSeleccionada(null);

      cargarDatos(certamenSeleccionado);
    } else {
      setJurados([]);
      setSalas([]);
    }
  }, [certamenSeleccionado]);

  // =========================================================
  // SELECCIONAR CERTAMEN
  // =========================================================

  const seleccionarCertamen = (id: number) => {
    setModalCertamenVisible(false);

    if (id !== certamenSeleccionado) {
      setCertamenSeleccionado(id);
    }
  };

  // =========================================================
  // ABRIR MODAL DE ASIGNACIÓN
  // =========================================================

  const abrirAsignacion = () => {
    if (jurados.length === 0) {
      Alert.alert(
        'Aviso',
        'No hay jurados registrados en este certamen.'
      );
      return;
    }

    if (salas.length === 0) {
      Alert.alert(
        'Aviso',
        'No hay salas registradas en este certamen.'
      );
      return;
    }

    setJuradoSeleccionado(null);
    setSalaSeleccionada(null);
    setModalVisible(true);
  };

  // =========================================================
  // EDITAR ASIGNACIÓN EXISTENTE
  // =========================================================

  const editarAsignacion = (jurado: Registro) => {
    const id = Number(jurado.Id_jurado ?? jurado.id_jurado);
    const sala = idSala(jurado);

    setJuradoSeleccionado(id);
    setSalaSeleccionada(sala);
    setModalVisible(true);
  };

  // =========================================================
  // GUARDAR ASIGNACIÓN
  // =========================================================

  const guardarAsignacion = async () => {
    if (
      !juradoSeleccionado ||
      !salaSeleccionada
    ) {
      Alert.alert(
        'Datos incompletos',
        'Selecciona un jurado y una sala.'
      );
      return;
    }

    try {
      setGuardando(true);

      await actualizarJurado(
        juradoSeleccionado,
        {
          Id_sala: salaSeleccionada,
        }
      );

      setModalVisible(false);
      setJuradoSeleccionado(null);
      setSalaSeleccionada(null);

      if (certamenSeleccionado !== null) {
        await cargarDatos(
          certamenSeleccionado
        );
      }

      Alert.alert(
        'Correcto',
        'La sala se asignó al jurado correctamente.'
      );
    } catch (error: any) {
      Alert.alert(
        'Error',
        error?.message ||
          'No se pudo asignar la sala.'
      );
    } finally {
      setGuardando(false);
    }
  };

  // =========================================================
  // QUITAR SALA ASIGNADA
  // =========================================================

  const quitarSala = async (
    jurado: Registro
  ) => {
    Alert.alert(
      'Quitar sala',
      '¿Deseas quitar la sala asignada a este jurado?',
      [
        {
          text: 'Cancelar',
          style: 'cancel',
        },
        {
          text: 'Quitar',
          style: 'destructive',
          onPress: async () => {
            try {
              setGuardando(true);

              await actualizarJurado(
                Number(jurado.Id_jurado),
                {
                  Id_sala: null,
                }
              );

              if (
                certamenSeleccionado !== null
              ) {
                await cargarDatos(
                  certamenSeleccionado
                );
              }

              Alert.alert(
                'Correcto',
                'Se quitó la sala del jurado.'
              );
            } catch (error: any) {
              Alert.alert(
                'Error',
                error?.message ||
                  'No se pudo quitar la sala.'
              );
            } finally {
              setGuardando(false);
            }
          },
        },
      ]
    );
  };

  // =========================================================
  // OBTENER NOMBRE DE SALA
  // =========================================================

  const nombreSala = (
    id: number | null
  ) => {
    if (!id) {
      return 'Sin sala asignada';
    }

    const sala = salas.find(
      (item) => Number(item.Id_sala ?? item.id_sala) === id
    );
    return sala?.Nombre ?? sala?.nombre ?? 'Sala no encontrada';
  };

  // =========================================================
  // SELECTOR DE CERTAMEN
  // =========================================================

  const renderSelectorCertamen = () => (
    <>
      <TouchableOpacity
        activeOpacity={0.85}
        style={styles.tarjetaCertamen}
        onPress={() =>
          setModalCertamenVisible(true)
        }
        disabled={certamenes.length === 0}
      >
        <View style={styles.iconoCertamen}>
          <Ionicons
            name={
              certamenActual &&
              esRally(certamenActual)
                ? 'trophy-outline'
                : 'bulb-outline'
            }
            size={27}
            color="#087B9B"
          />
        </View>

        <View style={styles.infoCertamen}>
          <Text
            style={styles.nombreCertamen}
            numberOfLines={1}
          >
            {certamenActual
              ? nombreCertamen(
                  certamenActual
                )
              : 'Cargando...'}
          </Text>

          <Text
            style={styles.tipoCertamen}
            numberOfLines={1}
          >
            {certamenActual
              ? esRally(certamenActual)
                ? 'RALLY'
                : 'INNOVATECNM'
              : ''}
          </Text>

          <Text
            style={styles.indicacionCertamen}
            numberOfLines={1}
          >
            Toca para cambiar de certamen
          </Text>
        </View>

        <View style={styles.flechaCertamen}>
          <Ionicons
            name="chevron-down"
            size={21}
            color="#FFFFFF"
          />
        </View>
      </TouchableOpacity>

      {/* MODAL PARA SELECCIONAR CERTAMEN */}

      <Modal
        visible={modalCertamenVisible}
        transparent
        animationType="fade"
        onRequestClose={() =>
          setModalCertamenVisible(false)
        }
      >
        <View
          style={
            styles.fondoModalCertamen
          }
        >
          <View
            style={styles.modalCertamen}
          >
            <View
              style={
                styles.encabezadoModalCertamen
              }
            >
              <Text
                style={
                  styles.tituloModalCertamen
                }
              >
                Seleccionar certamen
              </Text>

              <TouchableOpacity
                onPress={() =>
                  setModalCertamenVisible(
                    false
                  )
                }
              >
                <Ionicons
                  name="close"
                  size={30}
                  color="#263449"
                />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={
                false
              }
              contentContainerStyle={
                styles.listaCertamenes
              }
            >
              {certamenes.map((item) => {
                const id =
                  idCertamen(item);

                const seleccionado =
                  id ===
                  certamenSeleccionado;

                const rally =
                  esRally(item);

                return (
                  <TouchableOpacity
                    key={id}
                    activeOpacity={0.8}
                    style={[
                      styles.opcionCertamen,
                      seleccionado &&
                        styles.opcionCertamenActiva,
                    ]}
                    onPress={() =>
                      seleccionarCertamen(
                        id
                      )
                    }
                  >
                    <Ionicons
                      name={
                        rally
                          ? 'trophy-outline'
                          : 'bulb-outline'
                      }
                      size={32}
                      color={
                        seleccionado
                          ? '#16834D'
                          : '#087B9B'
                      }
                    />

                    <View
                      style={
                        styles.infoOpcionCertamen
                      }
                    >
                      <Text
                        style={[
                          styles.nombreOpcionCertamen,
                          seleccionado &&
                            styles.textoOpcionActivo,
                        ]}
                      >
                        {nombreCertamen(
                          item
                        )}
                      </Text>

                      <Text
                        style={[
                          styles.tipoOpcionCertamen,
                          seleccionado &&
                            styles.textoOpcionActivo,
                        ]}
                      >
                        {rally
                          ? 'RALLY'
                          : 'INNOVATECNM'}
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
                <Text
                  style={
                    styles.sinCertamenes
                  }
                >
                  No hay certámenes
                  InnovaTec registrados.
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
        contentContainerStyle={
          styles.contenido
        }
        showsVerticalScrollIndicator={false}
      >

        {/* ENCABEZADO CENTRADO */}

        <View style={styles.header}>
          <View
            style={styles.headerIcon}
          >
            <Ionicons
              name="people-outline"
              size={40}
              color="#0F766E"
            />
          </View>

          <Text style={styles.titulo}>
            Asignación de salas a jurados
          </Text>

          <Text
            style={styles.descripcion}
          >
            Selecciona un jurado registrado
            y una sala existente.
          </Text>
        </View>

        {/* CERTAMEN */}

        <Text style={styles.etiqueta}>
          Certamen InnovaTec
        </Text>

        {renderSelectorCertamen()}

        {/* BOTÓN ASIGNAR */}

        <TouchableOpacity
          style={styles.botonPrincipal}
          onPress={abrirAsignacion}
          disabled={
            cargando ||
            certamenSeleccionado === null
          }
        >
          <Ionicons
            name="link-outline"
            size={21}
            color="#FFFFFF"
          />

          <Text
            style={styles.textoBoton}
          >
            Asignar sala a jurado
          </Text>
        </TouchableOpacity>

        {/* LISTADO DE JURADOS */}

        <View
          style={styles.encabezado}
        >
          <Text
            style={styles.subtitulo}
          >
            Jurados registrados
          </Text>

          <TouchableOpacity
            onPress={() =>
              certamenSeleccionado !==
                null &&
              cargarDatos(
                certamenSeleccionado
              )
            }
            disabled={
              cargando ||
              certamenSeleccionado ===
                null
            }
          >
            <Ionicons
              name="refresh"
              size={25}
              color="#2563EB"
            />
          </TouchableOpacity>
        </View>

        {cargando ? (
          <ActivityIndicator
            size="large"
            color="#0F766E"
          />
        ) : jurados.length === 0 ? (
          <View
            style={styles.vacio}
          >
            <Ionicons
              name="people-outline"
              size={35}
              color="#64748B"
            />

            <Text
              style={
                styles.descripcion
              }
            >
              No hay jurados registrados
              en este certamen.
            </Text>
          </View>
        ) : (
          jurados.map((jurado) => {
            const salaActual =
              idSala(jurado);

            return (
              <View
                key={
                  jurado.Id_jurado
                }
                style={styles.tarjeta}
              >
                <Text style={styles.nombre}>
                  {nombreCompletoJurado(jurado)}
                </Text>

                <View style={styles.detalleDato}>
                  <Ionicons name="trophy-outline" size={17} color="#0F766E" />
                  <Text style={styles.detalleDatoTexto}>
                    Certamen: {nombreCertamen(certamenActual ?? {})}
                  </Text>
                </View>

                <View style={styles.detalleDato}>
                  <Ionicons name="business-outline" size={17} color="#0F766E" />
                  <Text style={styles.detalleDatoTexto}>
                    Sala: {nombreSala(salaActual)}
                  </Text>
                </View>

                {salaActual !== null && (() => {
                  const salaInfo = salas.find(
                    (item) => Number(item.Id_sala ?? item.id_sala) === salaActual
                  );
                  const ubicacion =
                    salaInfo?.Ubicacion ?? salaInfo?.ubicacion ??
                    salaInfo?.Edificio ?? salaInfo?.edificio ?? 'Sin ubicación';

                  return (
                    <>
                      <View style={styles.detalleDato}>
                        <Ionicons name="location-outline" size={17} color="#0F766E" />
                        <Text style={styles.detalleDatoTexto}>
                          Ubicación: {ubicacion}
                        </Text>
                      </View>
                      <View style={styles.detalleDato}>
                        <Ionicons name="person-outline" size={17} color="#0F766E" />
                        <Text style={styles.detalleDatoTexto}>
                          Encargado: {nombreEncargadoSala(salaInfo)}
                        </Text>
                      </View>
                    </>
                  );
                })()}

                <View style={styles.botonesTarjeta}>
                  <TouchableOpacity
                    style={styles.botonEditar}
                    onPress={() => editarAsignacion(jurado)}
                    disabled={guardando || salas.length === 0}
                  >
                    <Ionicons name="create-outline" size={17} color="#FFFFFF" />
                    <Text style={styles.textoBoton}>Editar</Text>
                  </TouchableOpacity>

                  {salaActual !== null && (
                    <TouchableOpacity
                      style={styles.botonQuitar}
                      onPress={() => quitarSala(jurado)}
                      disabled={guardando}
                    >
                      <Ionicons name="unlink-outline" size={17} color="#FFFFFF" />
                      <Text style={styles.textoBoton}>Quitar asignación</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* =====================================================
          MODAL DE ASIGNACIÓN
      ===================================================== */}

      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() =>
          setModalVisible(false)
        }
      >
        <View
          style={styles.fondoModal}
        >
          <View style={styles.modal}>

            <View
              style={
                styles.modalHeader
              }
            >
              <Ionicons
                name="people-outline"
                size={28}
                color="#0F766E"
              />

              <Text
                style={
                  styles.tituloModal
                }
              >
                Asignar sala a jurado
              </Text>
            </View>

            {/* JURADO */}

            <Text
              style={styles.etiqueta}
            >
              Seleccionar jurado
            </Text>

            <View
              style={styles.selector}
            >
              <Picker
                selectedValue={
                  juradoSeleccionado
                }
                onValueChange={(value) =>
                  setJuradoSeleccionado(
                    value == null
                      ? null
                      : Number(value)
                  )
                }
              >
                <Picker.Item
                  label="Selecciona un jurado"
                  value={null}
                />

                {jurados.map(
                  (jurado) => (
                    <Picker.Item
                      key={
                        jurado.Id_jurado
                      }
                      label={`${jurado.Nombre_usuario ||
                        jurado.Nombre ||
                        'Jurado'} - ${
                        jurado.Institucion ||
                        ''
                      }`}
                      value={Number(
                        jurado.Id_jurado
                      )}
                    />
                  )
                )}
              </Picker>
            </View>

            {/* SALA */}

            <Text
              style={styles.etiqueta}
            >
              Seleccionar sala
            </Text>

            <View
              style={styles.selector}
            >
              <Picker
                selectedValue={
                  salaSeleccionada
                }
                onValueChange={(value) =>
                  setSalaSeleccionada(
                    value == null
                      ? null
                      : Number(value)
                  )
                }
              >
                <Picker.Item
                  label="Selecciona una sala"
                  value={null}
                />

                {salas.map(
                  (sala) => (
                    <Picker.Item
                      key={
                        sala.Id_sala
                      }
                      label={`${sala.Nombre} - ${
                        sala.Ubicacion ||
                        'Sin ubicación'
                      }`}
                      value={Number(
                        sala.Id_sala
                      )}
                    />
                  )
                )}
              </Picker>
            </View>

            {/* GUARDAR */}

            <TouchableOpacity
              style={
                styles.botonGuardar
              }
              onPress={
                guardarAsignacion
              }
              disabled={guardando}
            >
              <Text
                style={
                  styles.textoBoton
                }
              >
                {guardando
                  ? 'Guardando...'
                  : 'Guardar asignación'}
              </Text>
            </TouchableOpacity>

            {/* CANCELAR */}

            <TouchableOpacity
              style={
                styles.botonCancelar
              }
              onPress={() =>
                setModalVisible(
                  false
                )
              }
              disabled={guardando}
            >
              <Text
                style={
                  styles.textoCancelar
                }
              >
                Cancelar
              </Text>
            </TouchableOpacity>

          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },

  contenido: {
    padding: 18,
    paddingBottom: 35,
  },

  // =========================================================
  // ENCABEZADO CENTRADO
  // =========================================================

  header: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },

  headerIcon: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: '#E6F4F1',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },

  titulo: {
    fontSize: 23, fontWeight: '800', color: '#002b45', textAlign: 'center'
  },

  descripcion: {
    color: '#64748B',
    marginTop: 7,
    marginBottom: 15,
    fontSize: 15,
    textAlign: 'center',
    width: '100%',
  },

  // =========================================================
  // ETIQUETAS
  // =========================================================

  etiqueta: {
    fontSize: 17,
    fontWeight: '700',
    color: '#263449',
    marginTop: 15,
    marginBottom: 12,
  },

  // =========================================================
  // SELECTOR DE CERTAMEN
  // =========================================================

  tarjetaCertamen: {
    height: 94,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
  },

  iconoCertamen: {
    width: 48,
    height: 48,
    borderRadius: 15,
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
    fontSize: 15,
    fontWeight: '800',
    color: '#111827',
  },

  tipoCertamen: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },

  indicacionCertamen: {
    fontSize: 10,
    fontWeight: '700',
    color: '#087B8B',
    marginTop: 3,
  },

  flechaCertamen: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#64748B',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 5,
  },

  // =========================================================
  // MODAL CERTAMENES
  // =========================================================

  fondoModalCertamen: {
    flex: 1,
    backgroundColor:
      'rgba(15, 23, 42, 0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },

  modalCertamen: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '88%',
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
  },

  encabezadoModalCertamen: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent:
      'space-between',
    paddingBottom: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },

  tituloModalCertamen: {
    fontSize: 23,
    fontWeight: '800',
    color: '#111827',
    flex: 1,
  },

  listaCertamenes: {
    paddingTop: 10,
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
    borderRadius: 16,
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

  // =========================================================
  // BOTÓN PRINCIPAL
  // =========================================================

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

  // =========================================================
  // LISTADO
  // =========================================================

  encabezado: {
    flexDirection: 'row',
    justifyContent:
      'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },

  subtitulo: {
    fontSize: 21,
    fontWeight: 'bold',
    color: '#1E293B',
  },

  tarjeta: {
    backgroundColor: '#FFFFFF',
    padding: 18,
    borderRadius: 20,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },

  nombre: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#1E293B',
  },

  estado: {
    color: '#15803D',
    fontWeight: '700',
    marginTop: 9,
    fontSize: 16,
  },

  detalleDato: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 9,
  },

  detalleDatoTexto: {
    flex: 1,
    color: '#475569',
    fontSize: 14,
  },

  botonesTarjeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 16,
  },

  botonEditar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#2563EB',
    paddingVertical: 11,
    paddingHorizontal: 15,
    borderRadius: 10,
  },

  vacio: {
    backgroundColor: '#FFFFFF',
    padding: 22,
    borderRadius: 16,
    alignItems: 'center',
  },

  // =========================================================
  // MODAL DE ASIGNACIÓN
  // =========================================================

  fondoModal: {
    flex: 1,
    backgroundColor:
      'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },

  modal: {
    width: '100%',
    maxWidth: 430,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
  },

  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 15,
  },

  tituloModal: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#1E293B',
    flex: 1,
  },

  selector: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    marginBottom: 12,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },

  botonGuardar: {
    backgroundColor: '#16A34A',
    padding: 15,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
  },

  botonQuitar: {
    flexDirection: 'row',
    gap: 7,
    backgroundColor: '#DC2626',
    paddingVertical: 11,
    paddingHorizontal: 13,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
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
});