import { useState, type FormEvent } from 'react';
import Swal from 'sweetalert2';
import { CreateRoomModal } from '../components/CreateRoomModal';
import { EMAIL_DOMAIN, joinRoom, saveSession } from '../lib/api';

const ROLE_OPTIONS: Record<string, 'student' | 'judge' | 'guest'> = {
  '1': 'student',
  '2': 'judge',
  '3': 'guest',
};

export function HomePage() {
  const [createOpen, setCreateOpen] = useState(false);
  const [code, setCode] = useState('');
  const [option, setOption] = useState('0');
  const [emailLocal, setEmailLocal] = useState('');
  const [joining, setJoining] = useState(false);

  const handleJoin = async (event: FormEvent) => {
    event.preventDefault();
    const role = ROLE_OPTIONS[option];
    if (!role) {
      await Swal.fire({
        icon: 'info',
        title: 'Selecciona la función',
        text: 'Debes escoger la función para entrar',
      });
      return;
    }
    if (role !== 'guest' && !emailLocal.trim()) {
      await Swal.fire({
        icon: 'warning',
        title: 'Ingresa tu correo',
        text: 'Escribe el correo institucional sin el @',
      });
      return;
    }
    setJoining(true);
    try {
      const session = await joinRoom(code.trim(), {
        role,
        ...(role === 'guest' ? {} : { email: `${emailLocal.trim()}${EMAIL_DOMAIN}` }),
      });
      saveSession(session);
      window.location.hash = '#/room';
    } catch (error) {
      await Swal.fire({
        icon: 'warning',
        title: 'Datos Incorrectos',
        text: error instanceof Error ? error.message : 'Verifica el usuario/código y el tipo de usuario',
      });
    } finally {
      setJoining(false);
    }
  };

  return (
    <div>
      <div className="header">
        <img
          src="/assets/uvm-logo.png"
          style={{
            maxHeight: 55,
            maxWidth: 55,
            border: '2px solid #88c426',
          }}
          className="w-25 rounded-circle float-start bg-white"
          alt="Logo UVM"
        />
        <h1 style={{ paddingLeft: 75 }}>Auxiliar de presentaciones virtual</h1>
      </div>
      <div className="cuerpo">
        <div className="container pt-5 text-center" style={{ minHeight: 500 }}>
          <h2>Bienvenido, crea o ingresa a una sala de videochat para continuar</h2>
          <br />
          <div className="row">
            <div className="col mb-5">
              <h3>Crea una sala:</h3>
              <br />
              <button
                type="button"
                style={{ backgroundColor: 'white', color: '#1d555b', border: '2px solid #1d555b' }}
                className="boton btn btn-lg"
                onClick={() => setCreateOpen(true)}
              >
                Crear
              </button>
            </div>
            <div className="col mb-5" style={{ borderLeft: '5px solid #860000' }}>
              <h3>Ingresa a una sala:</h3>
              <br />
              <form id="entrar" onSubmit={(event) => void handleJoin(event)}>
                <div className="row">
                  <div className="col form-floating mb-2 mt-2 text-dark">
                    <input
                      type="text"
                      className="form-control"
                      id="codigo"
                      name="codigo"
                      placeholder="Ingresa el código de la sala"
                      autoComplete="off"
                      required
                      value={code}
                      onChange={(event) => setCode(event.target.value)}
                    />
                    <label className="text-start form-control-lg" htmlFor="codigo">
                      Código de la sala
                    </label>
                  </div>
                  <div className="col form-floating mb-2 mt-2 text-dark">
                    <select
                      className="form-select"
                      id="opcion"
                      name="opcion"
                      value={option}
                      onChange={(event) => setOption(event.target.value)}
                    >
                      <option value="0">Selecciona</option>
                      <option value="1">Estudiante</option>
                      <option value="2">Jurado</option>
                      <option value="3">Invitado</option>
                    </select>
                    <label className="form-label form-control-lg" htmlFor="opcion">
                      Tipo de usuario:
                    </label>
                  </div>
                </div>
                {option === '1' || option === '2' ? (
                  <div id="usur" className="input-group input-group-lg mb-2 mt-2 text-dark">
                    <input
                      type="text"
                      className="form-control"
                      id="usuario"
                      name="usuario"
                      placeholder="Ingresa tu correo"
                      autoComplete="off"
                      value={emailLocal}
                      onChange={(event) => setEmailLocal(event.target.value)}
                    />
                    <span className="input-group-text">@uvm.edu.ve</span>
                  </div>
                ) : null}
                <button
                  style={{ backgroundColor: '#1d555b' }}
                  className="mb-2 mt-2 boton btn btn-lg text-white"
                  disabled={joining}
                >
                  {joining ? 'Entrando...' : 'Entrar'}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
      <div className="footer" style={{ height: 100 }}></div>
      <CreateRoomModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(newCode) => setCode(newCode)}
      />
    </div>
  );
}
