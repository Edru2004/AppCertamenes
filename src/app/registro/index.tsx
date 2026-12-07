import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  crearSolicitudRegistro,
  TipoSolicitudRegistro,
} from '../../services/api';

const AZUL = '#002b45';
const VERDE = '#9eb23b';

export default function RegistroScreen() {
  const router = useRouter();

  const [tipo, setTipo] = useState<TipoSolicitudRegistro>('Estudiante');
  const [nombre, setNombre] = useState('');
  const [apellidoPaterno, setApellidoPaterno] = useState('');
  const [apellidoMaterno, setApellidoMaterno] = useState('');
  const [correo, setCorreo] = useState('');
  const [numeroControl, setNumeroControl] = useState('');
  const [carrera, setCarrera] = useState('');
  const [semestre, setSemestre] = useState('');
  const [grupo, setGrupo] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [mostrarContrasena, setMostrarContrasena] = useState(false);
  const [mostrarConfirmacion, setMostrarConfirmacion] = useState(false);
  const [cargando, setCargando] = useState(false);

  const esEstudiante = tipo === 'Estudiante';

  const limpiarFormulario = () => {
    setNombre('');
    setApellidoPaterno('');
    setApellidoMaterno('');
    setCorreo('');
    setNumeroControl('');
    setCarrera('');
    setSemestre('');
    setGrupo('');
    setContrasena('');
    setConfirmacion('');
  };

  const enviarSolicitud = async () => {
    if (
      !nombre.trim() ||
      !apellidoPaterno.trim() ||
      !correo.trim() ||
      !contrasena ||
      !confirmacion
    ) {
      Alert.alert('Datos incompletos', 'Completa todos los campos obligatorios.');
      return;
    }

    if (
      esEstudiante &&
      (!numeroControl.trim() ||
        !carrera.trim() ||
        !semestre.trim() ||
        !grupo.trim())
    ) {
      Alert.alert(
        'Datos incompletos',
        'Completa el número de control, carrera, semestre y grupo.'
      );
      return;
    }

    const correoValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo.trim());

    if (!correoValido) {
      Alert.alert('Correo inválido', 'Escribe un correo electrónico válido.');
      return;
    }

    if (contrasena.length < 8) {
      Alert.alert(
        'Contraseña insegura',
        'La contraseña debe tener al menos 8 caracteres.'
      );
      return;
    }

    if (contrasena !== confirmacion) {
      Alert.alert('Contraseñas diferentes', 'Las contraseñas no coinciden.');
      return;
    }

    if (
      esEstudiante &&
      (!Number.isInteger(Number(semestre)) ||
        Number(semestre) < 1 ||
        Number(semestre) > 20)
    ) {
      Alert.alert('Semestre inválido', 'Ingresa un semestre válido.');
      return;
    }

    try {
      setCargando(true);

      await crearSolicitudRegistro({
        Nombre: nombre.trim(),
        App: apellidoPaterno.trim(),
        Apm: apellidoMaterno.trim() || undefined,
        Correo: correo.trim().toLowerCase(),
        Contrasena: contrasena,
        Contrasena_confirmation: confirmacion,
        Tipo_solicitud: tipo,
        ...(esEstudiante
          ? {
              Numero_control: numeroControl.trim(),
              Carrera: carrera.trim(),
              Semestre: Number(semestre),
              Grupo: grupo.trim(),
            }
          : {}),
      });

      Alert.alert(
        '¡Solicitud enviada!',
        'Tu solicitud fue registrada correctamente. El administrador deberá revisarla antes de que puedas iniciar sesión.',
        [
          {
            text: 'Aceptar',
            onPress: () => {
              limpiarFormulario();
              router.replace('/login');
            },
          },
        ]
      );
    } catch (error: any) {
      Alert.alert(
        'No se pudo enviar',
        error?.message || 'Ocurrió un error al registrar tu solicitud.'
      );
    } finally {
      setCargando(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.contenedor}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scroll}
      >
        <View style={styles.encabezado}>
          <TouchableOpacity
            style={styles.botonVolver}
            onPress={() => router.replace('/login')}
          >
            <Ionicons name="arrow-back" size={23} color="#fff" />
          </TouchableOpacity>

          <View style={styles.logo}>
            <Ionicons name="trophy" size={34} color={AZUL} />
          </View>

          <Text style={styles.tituloApp}>AppCertámenes</Text>
          <Text style={styles.subtituloApp}>
            Plataforma de gestión de certámenes
          </Text>
        </View>

        <View style={styles.tarjeta}>
          <Text style={styles.titulo}>Crear una cuenta</Text>
          <Text style={styles.descripcion}>
            Completa tus datos para enviar una solicitud de registro.
          </Text>

          <Text style={styles.seccion}>Tipo de usuario</Text>

          <View style={styles.tipos}>
            {([
              {
                valor: 'Estudiante',
                icono: 'school-outline',
                texto: 'Estudiante',
              },
              {
                valor: 'Docente',
                icono: 'book-outline',
                texto: 'Docente',
              },
              {
                valor: 'Personal de apoyo',
                icono: 'people-outline',
                texto: 'Personal de apoyo',
              },
            ] as const).map((item) => {
              const seleccionado = tipo === item.valor;

              return (
                <TouchableOpacity
                  key={item.valor}
                  style={[
                    styles.tipoBoton,
                    seleccionado && styles.tipoSeleccionado,
                  ]}
                  onPress={() => {
                    setTipo(item.valor);
                    limpiarFormulario();
                  }}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={item.icono}
                    size={24}
                    color={seleccionado ? AZUL : '#64748b'}
                  />
                  <Text
                    style={[
                      styles.tipoTexto,
                      seleccionado && styles.tipoTextoSeleccionado,
                    ]}
                  >
                    {item.texto}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.seccion}>Datos personales</Text>

          <Campo
            etiqueta="Nombre(s)"
            valor={nombre}
            cambiar={setNombre}
            placeholder="Ingresa tu nombre"
            icono="person-outline"
          />

          <Campo
            etiqueta="Apellido paterno"
            valor={apellidoPaterno}
            cambiar={setApellidoPaterno}
            placeholder="Ingresa tu apellido paterno"
            icono="person-outline"
          />

          <Campo
            etiqueta="Apellido materno"
            valor={apellidoMaterno}
            cambiar={setApellidoMaterno}
            placeholder="Ingresa tu apellido materno"
            icono="person-outline"
          />

          {esEstudiante && (
            <>
              <Text style={styles.seccion}>Datos académicos</Text>

              <Campo
                etiqueta="Número de control"
                valor={numeroControl}
                cambiar={setNumeroControl}
                placeholder="Ingresa tu número de control"
                icono="card-outline"
                maxLength={20}
              />

              <Campo
                etiqueta="Carrera"
                valor={carrera}
                cambiar={setCarrera}
                placeholder="Ingresa tu carrera"
                icono="school-outline"
              />

              <Campo
                etiqueta="Semestre"
                valor={semestre}
                cambiar={setSemestre}
                placeholder="Ej. 5"
                icono="calendar-outline"
                teclado="numeric"
                maxLength={2}
              />

              <Campo
                etiqueta="Grupo"
                valor={grupo}
                cambiar={setGrupo}
                placeholder="Ej. A"
                icono="people-outline"
                maxLength={50}
              />
            </>
          )}

          <Text style={styles.seccion}>Datos de acceso</Text>

          <Campo
            etiqueta="Correo electrónico"
            valor={correo}
            cambiar={setCorreo}
            placeholder="ejemplo@correo.com"
            icono="mail-outline"
            teclado="email-address"
          />

          <View style={styles.campoContenedor}>
            <Text style={styles.etiqueta}>Contraseña</Text>
            <View style={styles.inputContenedor}>
              <Ionicons name="lock-closed-outline" size={20} color="#718096" />
              <TextInput
                style={styles.input}
                value={contrasena}
                onChangeText={setContrasena}
                placeholder="Mínimo 8 caracteres"
                placeholderTextColor="#9ca3af"
                secureTextEntry={!mostrarContrasena}
                autoCapitalize="none"
              />
              <TouchableOpacity
                onPress={() => setMostrarContrasena(!mostrarContrasena)}
              >
                <Ionicons
                  name={mostrarContrasena ? 'eye-off-outline' : 'eye-outline'}
                  size={21}
                  color="#718096"
                />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.campoContenedor}>
            <Text style={styles.etiqueta}>Confirmar contraseña</Text>
            <View style={styles.inputContenedor}>
              <Ionicons name="lock-closed-outline" size={20} color="#718096" />
              <TextInput
                style={styles.input}
                value={confirmacion}
                onChangeText={setConfirmacion}
                placeholder="Repite tu contraseña"
                placeholderTextColor="#9ca3af"
                secureTextEntry={!mostrarConfirmacion}
                autoCapitalize="none"
              />
              <TouchableOpacity
                onPress={() => setMostrarConfirmacion(!mostrarConfirmacion)}
              >
                <Ionicons
                  name={
                    mostrarConfirmacion ? 'eye-off-outline' : 'eye-outline'
                  }
                  size={21}
                  color="#718096"
                />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.aviso}>
            <Ionicons
              name="information-circle-outline"
              size={22}
              color={AZUL}
            />
            <Text style={styles.avisoTexto}>
              Tu cuenta no estará activa inmediatamente. El administrador
              deberá revisar y aprobar tu solicitud.
            </Text>
          </View>

          <TouchableOpacity
            style={[
              styles.botonEnviar,
              cargando && styles.botonDeshabilitado,
            ]}
            onPress={enviarSolicitud}
            disabled={cargando}
            activeOpacity={0.85}
          >
            {cargando ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Text style={styles.textoEnviar}>Enviar solicitud</Text>
                <Ionicons name="arrow-forward" size={20} color="#fff" />
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.botonLogin}
            onPress={() => router.replace('/login')}
          >
            <Text style={styles.textoLogin}>
              ¿Ya tienes cuenta?{' '}
              <Text style={styles.textoLoginNegrita}>Inicia sesión</Text>
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.pie}>
          AppCertámenes · Registro de usuarios
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// IMPORTANTE: este componente está fuera de RegistroScreen.
// Así no se reinicia el TextInput cada vez que escribes.

function Campo({
  etiqueta,
  valor,
  cambiar,
  placeholder,
  icono,
  teclado = 'default',
  seguro = false,
  maxLength,
}: {
  etiqueta: string;
  valor: string;
  cambiar: (valor: string) => void;
  placeholder: string;
  icono: keyof typeof Ionicons.glyphMap;
  teclado?: 'default' | 'email-address' | 'numeric';
  seguro?: boolean;
  maxLength?: number;
}) {
  return (
    <View style={styles.campoContenedor}>
      <Text style={styles.etiqueta}>{etiqueta}</Text>
      <View style={styles.inputContenedor}>
        <Ionicons name={icono} size={20} color="#718096" />
        <TextInput
          style={styles.input}
          value={valor}
          onChangeText={cambiar}
          placeholder={placeholder}
          placeholderTextColor="#9ca3af"
          keyboardType={teclado}
          secureTextEntry={seguro}
          autoCapitalize={teclado === 'email-address' ? 'none' : 'words'}
          maxLength={maxLength}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    flex: 1,
    backgroundColor: '#f1f4f8',
  },
  scroll: {
    flexGrow: 1,
    paddingBottom: 25,
  },
  encabezado: {
    backgroundColor: AZUL,
    alignItems: 'center',
    paddingTop: 55,
    paddingBottom: 35,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  botonVolver: {
    position: 'absolute',
    left: 20,
    top: 48,
    padding: 8,
  },
  logo: {
    width: 65,
    height: 65,
    borderRadius: 33,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  tituloApp: {
    color: '#fff',
    fontSize: 25,
    fontWeight: '800',
  },
  subtituloApp: {
    color: '#d8e1e8',
    fontSize: 12,
    marginTop: 5,
  },
  tarjeta: {
    backgroundColor: '#fff',
    marginHorizontal: 18,
    marginTop: -15,
    borderRadius: 22,
    padding: 22,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  titulo: {
    color: AZUL,
    fontSize: 23,
    fontWeight: '800',
  },
  descripcion: {
    color: '#718096',
    fontSize: 13,
    lineHeight: 20,
    marginTop: 7,
    marginBottom: 15,
  },
  seccion: {
    color: AZUL,
    fontSize: 15,
    fontWeight: '800',
    marginTop: 19,
    marginBottom: 12,
  },
  tipos: {
    flexDirection: 'row',
    gap: 8,
  },
  tipoBoton: {
    flex: 1,
    minHeight: 83,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 7,
    gap: 6,
  },
  tipoSeleccionado: {
    borderColor: VERDE,
    backgroundColor: '#f4f7e9',
    borderWidth: 2,
  },
  tipoTexto: {
    color: '#64748b',
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
  },
  tipoTextoSeleccionado: {
    color: AZUL,
    fontWeight: '800',
  },
  campoContenedor: {
    marginBottom: 13,
  },
  etiqueta: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 7,
  },
  inputContenedor: {
    minHeight: 49,
    backgroundColor: '#f7f9fb',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 11,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  input: {
    flex: 1,
    color: '#1e293b',
    fontSize: 14,
    paddingVertical: 11,
  },
  aviso: {
    backgroundColor: '#f0f4f8',
    borderRadius: 12,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    marginTop: 10,
  },
  avisoTexto: {
    flex: 1,
    color: '#475569',
    fontSize: 12,
    lineHeight: 18,
  },
  botonEnviar: {
    backgroundColor: AZUL,
    minHeight: 52,
    borderRadius: 12,
    marginTop: 22,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  botonDeshabilitado: {
    opacity: 0.65,
  },
  textoEnviar: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '800',
  },
  botonLogin: {
    alignItems: 'center',
    marginTop: 19,
    paddingVertical: 8,
  },
  textoLogin: {
    color: '#64748b',
    fontSize: 13,
  },
  textoLoginNegrita: {
    color: AZUL,
    fontWeight: '800',
  },
  pie: {
    textAlign: 'center',
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 20,
  },
});