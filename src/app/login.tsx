import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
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

import { loginUsuario } from '../services/api';

export default function LoginScreen() {
  const router = useRouter();

  const [correo, setCorreo] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [cargando, setCargando] = useState(false);
  const [mostrarContrasena, setMostrarContrasena] = useState(false);

  // Normaliza el texto del rol para comparar fácilmente
  const normalizarRol = (rol: unknown): string =>
    String(rol ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ');

  const handleLogin = async () => {
    if (!correo.trim() || !contrasena) {
      Alert.alert('Atención', 'Por favor ingresa correo y contraseña.');
      return;
    }

    if (cargando) return;

    setCargando(true);

    try {
      const datos = await loginUsuario(correo.trim(), contrasena);

      if (!datos.access_token || !datos.user) {
        throw new Error('La respuesta de la API no contiene el token o los datos del usuario.');
      }

      const usuario = datos.user;

      // =========================================================
      // 🔍 AQUÍ ESTÁ EL CONSOLE.LOG PARA DIAGNOSTICAR TU BACKEND
      // Revisa la terminal de Expo al hacer login para ver el valor real
      // =========================================================
      console.log('--- DATOS DEL USUARIO RECIBIDOS DESDE LARAVEL ---');
      console.log('Objeto Usuario completo:', usuario);
      console.log('Valor de usuario.Rol:', usuario.Rol);
      console.log('Valor de usuario.rol:', usuario.rol);
      console.log('Valor de usuario.id_rol:', usuario.id_rol);

      // Leemos el rol independientemente de cómo venga escrito en la BD
      const valorRol = usuario.Rol ?? usuario.rol ?? usuario.id_rol ?? '';
      const rol = normalizarRol(valorRol);

      console.log('Rol Normalizado resultante:', rol);

      // Flexibilizamos la detección de Administrador
      const esAdministrador =
        rol === 'admin' ||
        rol === 'administrador' ||
        rol === 'administrador de sistema' ||
        rol === 'administrador general' ||
        valorRol === 1 ||
        valorRol === '1';

      const esLider =
        rol === 'lider' ||
        rol === 'lider de equipo' ||
        rol === 'lider de equipos' ||
        rol === 'jefe de equipo' ||
        valorRol === 2 ||
        valorRol === '2';

      const esJurado =
        rol === 'jurado' ||
        rol === 'juez' ||
        rol === 'evaluador' ||
        valorRol === 3 ||
        valorRol === '3';

      const esPersonalApoyo =
        rol === 'personal de apoyo' ||
        rol === 'asistente' ||
        rol === 'auxiliar' ||
        valorRol === 4 ||
        valorRol === '4';

      console.log('¿Es Administrador?:', esAdministrador);
      console.log('¿Es Líder?:', esLider);
      console.log('¿Es Jurado?:', esJurado);
      console.log('¿Es Personal de Apoyo?:', esPersonalApoyo);

      // Verificación de acceso
      if (!esAdministrador && !esLider && !esJurado && !esPersonalApoyo) {
        Alert.alert(
          'Rol no reconocido',
          `El rol "${valorRol || 'sin rol'}" no tiene un panel configurado.`
        );
        return;
      }

      // Guardar datos en AsyncStorage
      await AsyncStorage.multiSet([
        ['userToken', String(datos.access_token)],
        ['userData', JSON.stringify(usuario)],
        ['userRole', rol],
      ]);

      Alert.alert(
        '¡Bienvenido!',
        `Hola, ${usuario.Nombre || usuario.Usuario || usuario.name || 'Usuario'}`
      );

      // Redirección limpia a las carpetas raíz de cada grupo
      if (esAdministrador) {
        router.replace('/(admin)/seleccion' as any);
      } else if (esLider) {
        router.replace('/(lider)' as any);
      } else if (esJurado) {
        router.replace('/(jurado)' as any);
      } else if (esPersonalApoyo) {
        router.replace('/(personal-apoyo)' as any);
      }
    } catch (error: any) {
      const mensaje = error?.message || 'No se pudo conectar al servidor';
      Alert.alert('Error al iniciar sesión', mensaje);
    } finally {
      setCargando(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.scrollContainer} keyboardShouldPersistTaps="handled">
        {/* Cabecera / Identidad */}
        <View style={styles.headerSection}>
          <View style={styles.logoCircle}>
            <Ionicons name="trophy" size={42} color="#002b45" />
          </View>
          <Text style={styles.title}>EvaluaTec</Text>
          <Text style={styles.subtitle}>GESTIÓN DE CERTÁMENES ACADÉMICOS</Text>
          <Text style={styles.subtitle}>Evaluar · Innovar · Competir</Text>
 
 </View>
 

        {/* Tarjeta del Formulario */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Iniciar Sesión</Text>
          <Text style={styles.cardSubtitle}>Ingresa tus credenciales para acceder al sistema</Text>

          {/* Campo Correo Electrónico */}
          <Text style={styles.label}>Correo Electrónico</Text>
          <View style={styles.inputContainer}>
            <Ionicons name="mail-outline" size={20} color="#666" style={styles.inputIcon} />
            <TextInput
              placeholder="ejemplo@itssmt.edu.mx"
              value={correo}
              onChangeText={setCorreo}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholderTextColor="#999"
              editable={!cargando}
              style={styles.input}
              returnKeyType="next"
            />
          </View>

          {/* Campo Contraseña */}
          <Text style={styles.label}>Contraseña</Text>
          <View style={styles.inputContainer}>
            <Ionicons name="lock-closed-outline" size={20} color="#666" style={styles.inputIcon} />
            <TextInput
              placeholder="••••••••"
              value={contrasena}
              onChangeText={setContrasena}
              secureTextEntry={!mostrarContrasena}
              placeholderTextColor="#999"
              editable={!cargando}
              style={styles.input}
              returnKeyType="done"
              onSubmitEditing={handleLogin}
            />
            <TouchableOpacity
              onPress={() => setMostrarContrasena(!mostrarContrasena)}
              disabled={cargando}
            >
              <Ionicons
                name={mostrarContrasena ? 'eye-off-outline' : 'eye-outline'}
                size={20}
                color="#666"
              />
            </TouchableOpacity>
          </View>

          {/* Botón de Iniciar Sesión */}
          <TouchableOpacity
            style={[styles.btnLogin, cargando && styles.btnDisabled]}
            onPress={handleLogin}
            disabled={cargando}
            activeOpacity={0.8}
          >
            {cargando ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <>
                <Text style={styles.btnLoginText}>Iniciar Sesión</Text>
                <Ionicons name="arrow-forward" size={18} color="#fff" />
              </>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.btnRegistro}
            onPress={() => router.push('/registro' as never)}
            activeOpacity={0.8}
          >
            <Text style={styles.btnRegistroText}>
              ¿No tienes cuenta? Crear cuenta
            </Text>
          </TouchableOpacity>
        </View>

        {/* Pie de página */}
        <Text style={styles.footerText}>
          @ACAM-DRBP 2027 ITSSMT
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#002b45',
  },
  scrollContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  headerSection: {
    alignItems: 'center',
    marginBottom: 25,

  },

  btnRegistro: {
    marginTop: 18,
    alignItems: 'center',
    paddingVertical: 10,
  },

  btnRegistroText: {
    color: '#002b45',
    fontSize: 14,
    fontWeight: '700',
  },
  logoCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  title: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#fff',
    letterSpacing: 0.5,
  },
  subtitle: {
    fontSize: 12,
    color: '#a0b2c6',
    textAlign: 'center',
    marginTop: 4,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 22,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#002b45',
  },
  cardSubtitle: {
    fontSize: 12,
    color: '#666',
    marginBottom: 20,
    marginTop: 2,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#333',
    marginBottom: 6,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f5f7fa',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    paddingHorizontal: 12,
    height: 46,
    marginBottom: 16,
  },
  inputIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    color: '#333',
    fontSize: 14,
  },
  btnLogin: {
    flexDirection: 'row',
    backgroundColor: '#9eb23b',
    borderRadius: 10,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
    gap: 8,
    elevation: 2,
  },
  btnDisabled: {
    backgroundColor: '#b5c469',
  },
  btnLoginText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  footerText: {
    textAlign: 'center',
    color: '#7a92a8',
    fontSize: 11,
    marginTop: 25,
  },
});