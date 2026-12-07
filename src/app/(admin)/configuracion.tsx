
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  eliminarTodaLaInformacion,
  generarRespaldoBD,
} from '../../services/api';

const TEXTO_CONFIRMACION = 'ELIMINAR TODO';

export default function Configuracion() {
  const [cargandoRespaldo, setCargandoRespaldo] = useState(false);
  const [cargandoEliminacion, setCargandoEliminacion] = useState(false);
  const [modalEliminacion, setModalEliminacion] = useState(false);
  const [confirmacion, setConfirmacion] = useState('');

  const realizarRespaldo = async () => {
    try {
      setCargandoRespaldo(true);

      const resultado = await generarRespaldoBD();

      Alert.alert(
        'Respaldo generado',
        `El archivo ${resultado.nombre} se ha descargado correctamente.`
      );
    } catch (error: any) {
      console.error('Error al generar respaldo:', error);

      Alert.alert(
        'Error',
        error?.message ||
          'No fue posible generar el respaldo de la base de datos.'
      );
    } finally {
      setCargandoRespaldo(false);
    }
  };

  const abrirModalEliminacion = () => {
    setConfirmacion('');
    setModalEliminacion(true);
  };

  const cerrarModalEliminacion = () => {
    if (cargandoEliminacion) return;

    setModalEliminacion(false);
    setConfirmacion('');
  };

  const ejecutarEliminacion = async () => {
    if (confirmacion.trim() !== TEXTO_CONFIRMACION) {
      Alert.alert(
        'Confirmación incorrecta',
        `Escribe exactamente ${TEXTO_CONFIRMACION} para continuar.`
      );
      return;
    }

    try {
      setCargandoEliminacion(true);

      const respuesta = await eliminarTodaLaInformacion(
        TEXTO_CONFIRMACION
      );

      setModalEliminacion(false);
      setConfirmacion('');

      Alert.alert(
        'Operación completada',
        respuesta?.message ||
          'La información fue eliminada correctamente. La cuenta administradora se conservó.',
        [
          {
            text: 'Aceptar',
            onPress: () => {},
          },
        ]
      );
    } catch (error: any) {
      console.error('Error al eliminar información:', error);

      Alert.alert(
        'No se pudo completar',
        error?.message ||
          'Ocurrió un error al eliminar la información. Verifica la conexión con el servidor.'
      );
    } finally {
      setCargandoEliminacion(false);
    }
  };

  const confirmacionValida =
    confirmacion.trim() === TEXTO_CONFIRMACION;

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.contenido}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.encabezado}>
          <View style={styles.iconoEncabezado}>
            <Ionicons
              name="settings-outline"
              size={30}
              color="#247BFE"
            />
          </View>

          <Text style={styles.titulo}>
            Configuración de la app
          </Text>

          <Text style={styles.subtitulo}>
            Administra la información y los respaldos de EvaluaTec.
          </Text>
        </View>

        {/* RESPALDO */}
        <View style={styles.tarjeta}>
          <View style={styles.filaTitulo}>
            <View style={styles.iconoAzul}>
              <Ionicons
                name="cloud-download-outline"
                size={25}
                color="#247BFE"
              />
            </View>

            <View style={styles.textos}>
              <Text style={styles.tituloTarjeta}>
                Respaldo de la base de datos
              </Text>

              <Text style={styles.descripcion}>
                Genera una copia de seguridad de la información almacenada
                en EvaluaTec.
              </Text>
            </View>
          </View>

          <View style={styles.informacion}>
            <Ionicons
              name="information-circle-outline"
              size={18}
              color="#64748B"
            />

            <Text style={styles.textoInformacion}>
              El respaldo incluye la estructura de las tablas y los datos
              registrados.
            </Text>
          </View>

          <TouchableOpacity
            style={[
              styles.boton,
              cargandoRespaldo && styles.botonDeshabilitado,
            ]}
            onPress={realizarRespaldo}
            disabled={cargandoRespaldo || cargandoEliminacion}
            activeOpacity={0.8}
          >
            {cargandoRespaldo ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Ionicons
                name="download-outline"
                size={21}
                color="#FFFFFF"
              />
            )}

            <Text style={styles.textoBoton}>
              {cargandoRespaldo
                ? 'Generando respaldo...'
                : 'Generar respaldo'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* ELIMINACIÓN */}
        <View style={styles.tarjeta}>
          <View style={styles.filaTitulo}>
            <View style={styles.iconoRojo}>
              <Ionicons
                name="trash-outline"
                size={25}
                color="#DC2626"
              />
            </View>

            <View style={styles.textos}>
              <Text style={styles.tituloTarjeta}>
                Eliminar información
              </Text>

              <Text style={styles.descripcion}>
                Permite limpiar los registros de la aplicación conservando
                su estructura y la cuenta administradora.
              </Text>
            </View>
          </View>

          <View style={styles.advertencia}>
            <Ionicons
              name="warning-outline"
              size={19}
              color="#B45309"
            />

            <Text style={styles.textoAdvertencia}>
              Esta acción es permanente. Se eliminarán los registros
              seleccionados y los archivos asociados.
            </Text>
          </View>

          <TouchableOpacity
            style={[
              styles.botonEliminar,
              cargandoEliminacion && styles.botonDeshabilitado,
            ]}
            onPress={abrirModalEliminacion}
            disabled={cargandoEliminacion || cargandoRespaldo}
            activeOpacity={0.8}
          >
            <Ionicons
              name="trash-outline"
              size={20}
              color="#FFFFFF"
            />

            <Text style={styles.textoBoton}>
              Eliminar información
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.version}>
          EvaluaTec · Configuración
        </Text>
      </ScrollView>

      {/* MODAL DE CONFIRMACIÓN */}
      <Modal
        visible={modalEliminacion}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={cerrarModalEliminacion}
      >
        <KeyboardAvoidingView
          style={styles.fondoModal}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={0}
        >
          <View style={styles.contenedorModal}>
            <ScrollView
              style={styles.scrollModal}
              contentContainerStyle={styles.contenidoModal}
              showsVerticalScrollIndicator={true}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              bounces={false}
            >
              <View style={styles.iconoModal}>
                <Ionicons name="warning" size={34} color="#DC2626" />
              </View>

              <Text style={styles.tituloModal}>
                ¿Eliminar toda la información?
              </Text>

              <Text style={styles.descripcionModal}>
                Esta operación eliminará los registros de la aplicación.
                Antes de continuar, asegúrate de tener un respaldo reciente.
              </Text>

              <View style={styles.listaConservada}>
                <Text style={styles.subtituloLista}>Se conservará:</Text>

                <View style={styles.filaLista}>
                  <Ionicons name="checkmark-circle" size={18} color="#16A34A" />
                  <Text style={styles.textoLista}>La cuenta administradora.</Text>
                </View>

                <View style={styles.filaLista}>
                  <Ionicons name="checkmark-circle" size={18} color="#16A34A" />
                  <Text style={styles.textoLista}>
                    La estructura completa de la base de datos.
                  </Text>
                </View>

                <View style={styles.filaLista}>
                  <Ionicons name="checkmark-circle" size={18} color="#16A34A" />
                  <Text style={styles.textoLista}>
                    Las tablas, columnas, relaciones y migraciones.
                  </Text>
                </View>
              </View>

              <View style={styles.listaEliminada}>
                <Text style={styles.subtituloLista}>Se eliminará:</Text>

                <View style={styles.filaLista}>
                  <Ionicons name="close-circle" size={18} color="#DC2626" />
                  <Text style={styles.textoLista}>
                    Los registros de los demás usuarios y de la aplicación.
                  </Text>
                </View>

                <View style={styles.filaLista}>
                  <Ionicons name="close-circle" size={18} color="#DC2626" />
                  <Text style={styles.textoLista}>
                    Los archivos asociados a los registros eliminados.
                  </Text>
                </View>
              </View>

              <Text style={styles.etiquetaConfirmacion}>
                Para confirmar, escribe:
              </Text>

              <Text style={styles.textoClave}>{TEXTO_CONFIRMACION}</Text>

              <TextInput
                style={styles.inputConfirmacion}
                value={confirmacion}
                onChangeText={setConfirmacion}
                placeholder="Escribe ELIMINAR TODO"
                placeholderTextColor="#94A3B8"
                autoCapitalize="characters"
                autoCorrect={false}
                editable={!cargandoEliminacion}
                maxLength={30}
                returnKeyType="done"
              />

              <TouchableOpacity
                style={[
                  styles.botonConfirmar,
                  (!confirmacionValida || cargandoEliminacion) &&
                    styles.botonDeshabilitado,
                ]}
                onPress={ejecutarEliminacion}
                disabled={!confirmacionValida || cargandoEliminacion}
                activeOpacity={0.8}
              >
                {cargandoEliminacion ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Ionicons name="trash-outline" size={19} color="#FFFFFF" />
                )}

                <Text style={styles.textoBoton}>
                  {cargandoEliminacion
                    ? 'Eliminando información...'
                    : 'Confirmar eliminación'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.botonCancelar}
                onPress={cerrarModalEliminacion}
                disabled={cargandoEliminacion}
                activeOpacity={0.8}
              >
                <Text style={styles.textoCancelar}>Cancelar</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F7FB',
  },
  contenido: {
    padding: 20,
    paddingBottom: 35,
  },
  encabezado: {
    alignItems: 'center',
    marginBottom: 25,
    marginTop: 12,
  },
  iconoEncabezado: {
    width: 65,
    height: 65,
    borderRadius: 20,
    backgroundColor: '#E8F1FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 13,
  },
  titulo: {
    fontSize: 23,
    fontWeight: 'bold',
    color: '#1E293B',
    textAlign: 'center',
  },
  subtitulo: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 7,
    lineHeight: 21,
  },
  tarjeta: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#E5EAF1',
  },
  filaTitulo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconoAzul: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#E8F1FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 13,
  },
  iconoRojo: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 13,
  },
  textos: {
    flex: 1,
  },
  tituloTarjeta: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1E293B',
    marginBottom: 5,
  },
  descripcion: {
    fontSize: 13,
    color: '#64748B',
    lineHeight: 19,
  },
  informacion: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#F1F5F9',
    padding: 12,
    borderRadius: 10,
    marginTop: 17,
    gap: 8,
  },
  textoInformacion: {
    flex: 1,
    fontSize: 12,
    color: '#475569',
    lineHeight: 18,
  },
  boton: {
    backgroundColor: '#247BFE',
    borderRadius: 11,
    paddingVertical: 14,
    marginTop: 18,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 9,
  },
  botonDeshabilitado: {
    opacity: 0.55,
  },
  textoBoton: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  advertencia: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FFF7ED',
    padding: 12,
    borderRadius: 10,
    marginTop: 17,
    gap: 8,
  },
  textoAdvertencia: {
    flex: 1,
    color: '#92400E',
    fontSize: 12,
    lineHeight: 18,
  },
  botonEliminar: {
    backgroundColor: '#DC2626',
    borderRadius: 11,
    paddingVertical: 14,
    marginTop: 18,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 9,
  },
  version: {
    textAlign: 'center',
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 10,
  },

  // MODAL
  fondoModal: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  contenedorModal: {
    width: '100%',
    maxWidth: 430,
    maxHeight: '100%',
    flexShrink: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
  },
  scrollModal: {
    width: '100%',
    flexShrink: 1,
  },
  contenidoModal: {
    padding: 20,
    paddingBottom: 12,
  },
  iconoModal: {
    width: 62,
    height: 62,
    borderRadius: 20,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    marginBottom: 14,
  },
  tituloModal: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1E293B',
    textAlign: 'center',
    marginBottom: 9,
  },
  descripcionModal: {
    fontSize: 13,
    color: '#64748B',
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 16,
  },
  listaConservada: {
    backgroundColor: '#F0FDF4',
    borderRadius: 11,
    padding: 12,
    marginBottom: 10,
  },
  listaEliminada: {
    backgroundColor: '#FEF2F2',
    borderRadius: 11,
    padding: 12,
    marginBottom: 16,
  },
  subtituloLista: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#334155',
    marginBottom: 9,
  },
  filaLista: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 7,
  },
  textoLista: {
    flex: 1,
    fontSize: 12,
    color: '#475569',
    lineHeight: 18,
  },
  etiquetaConfirmacion: {
    fontSize: 13,
    color: '#475569',
    marginBottom: 5,
  },
  textoClave: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#DC2626',
    marginBottom: 9,
  },
  inputConfirmacion: {
    height: 48,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 13,
    color: '#1E293B',
    fontSize: 14,
    marginBottom: 14,
  },
  botonConfirmar: {
    backgroundColor: '#DC2626',
    borderRadius: 11,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 9,
  },
  botonCancelar: {
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 5,
  },
  textoCancelar: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: 'bold',
  },
});
