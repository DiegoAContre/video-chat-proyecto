import { useEffect, useState } from 'react';
import Swal from 'sweetalert2';
import type { Career } from '../../shared/types';
import {
  EMAIL_DOMAIN,
  createRoom,
  listCareers,
  lookupDefender,
  lookupJudge,
  type DefenderPayload,
  type JudgePayload,
} from '../lib/api';
import { Modal } from './Modal';

interface DefenderFormState {
  id: number | null;
  emailLocal: string;
  firstName: string;
  lastName: string;
  idCard: string;
  careerId: string;
}

interface JudgeFormState {
  id: number | null;
  emailLocal: string;
  firstName: string;
  lastName: string;
}

function emptyDefender(): DefenderFormState {
  return { id: null, emailLocal: '', firstName: '', lastName: '', idCard: '', careerId: '' };
}

function emptyJudge(): JudgeFormState {
  return { id: null, emailLocal: '', firstName: '', lastName: '' };
}

interface RoomFormProps {
  open: boolean;
  onClose: () => void;
  onCreated: (code: string) => void;
}

export function CreateRoomModal({ open, onClose, onCreated }: RoomFormProps) {
  const [careers, setCareers] = useState<Career[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [defender1, setDefender1] = useState<DefenderFormState>(emptyDefender);
  const [defender2, setDefender2] = useState<DefenderFormState>(emptyDefender);
  const [hasSecondDefender, setHasSecondDefender] = useState(false);
  const [judge1, setJudge1] = useState<JudgeFormState>(emptyJudge);
  const [judge2, setJudge2] = useState<JudgeFormState>(emptyJudge);
  const [judge3, setJudge3] = useState<JudgeFormState>(emptyJudge);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    listCareers()
      .then((list) => {
        if (cancelled) return;
        setCareers(list);
        const firstCareerId = list[0] ? String(list[0].id) : '';
        setDefender1((previous) =>
          previous.careerId ? previous : { ...previous, careerId: firstCareerId },
        );
        setDefender2((previous) =>
          previous.careerId ? previous : { ...previous, careerId: firstCareerId },
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open]);

  const reset = () => {
    setTitle('');
    setDescription('');
    setDefender1(emptyDefender());
    setDefender2(emptyDefender());
    setHasSecondDefender(false);
    setJudge1(emptyJudge());
    setJudge2(emptyJudge());
    setJudge3(emptyJudge());
  };

  const findDefender = async (form: DefenderFormState, setForm: (next: DefenderFormState) => void) => {
    const local = form.emailLocal.trim();
    if (!local) {
      await Swal.fire({
        icon: 'warning',
        title: 'Ingresa un correo',
        text: 'Escribe el correo institucional sin el @',
      });
      return;
    }
    try {
      const defender = await lookupDefender(`${local}${EMAIL_DOMAIN}`);
      setForm({
        id: defender.id,
        emailLocal: local,
        firstName: defender.firstName,
        lastName: defender.lastName,
        idCard: defender.idCard,
        careerId: String(defender.careerId),
      });
    } catch {
      await Swal.fire({
        icon: 'error',
        title: 'No registrado',
        text: 'Este correo no se encuentra registrado (revisa el correo)',
      });
      setForm({ ...form, id: null, firstName: '', lastName: '', idCard: '' });
    }
  };

  const findJudge = async (form: JudgeFormState, setForm: (next: JudgeFormState) => void) => {
    const local = form.emailLocal.trim();
    if (!local) {
      await Swal.fire({
        icon: 'warning',
        title: 'Ingresa un correo',
        text: 'Escribe el correo institucional sin el @',
      });
      return;
    }
    try {
      const judge = await lookupJudge(`${local}${EMAIL_DOMAIN}`);
      setForm({
        id: judge.id,
        emailLocal: local,
        firstName: judge.firstName,
        lastName: judge.lastName,
      });
    } catch {
      await Swal.fire({
        icon: 'error',
        title: 'No registrado',
        text: 'Este correo no se encuentra registrado (revisa el correo)',
      });
      setForm({ ...form, id: null, firstName: '', lastName: '' });
    }
  };

  const buildDefender = (form: DefenderFormState, label: string): DefenderPayload => {
    if (form.id !== null) return { id: form.id };
    const emailLocal = form.emailLocal.trim();
    const firstName = form.firstName.trim();
    const lastName = form.lastName.trim();
    const idCard = form.idCard.trim();
    if (!emailLocal || !firstName || !lastName || !idCard || !form.careerId) {
      throw new Error(`Completa todos los datos del ${label}`);
    }
    return {
      firstName,
      lastName,
      idCard,
      email: `${emailLocal}${EMAIL_DOMAIN}`,
      careerId: Number(form.careerId),
    };
  };

  const buildJudge = (form: JudgeFormState, label: string): JudgePayload => {
    if (form.id !== null) return { id: form.id };
    const emailLocal = form.emailLocal.trim();
    const firstName = form.firstName.trim();
    const lastName = form.lastName.trim();
    if (!emailLocal || !firstName || !lastName) {
      throw new Error(`Completa todos los datos de ${label}`);
    }
    return { firstName, lastName, email: `${emailLocal}${EMAIL_DOMAIN}` };
  };

  const handleSubmit = async () => {
    if (!title.trim()) {
      await Swal.fire({
        icon: 'warning',
        title: 'Ingresa un título',
        text: 'Es necesario incluir el título del proyecto de la sala',
      });
      return;
    }
    if (!description.trim()) {
      await Swal.fire({
        icon: 'warning',
        title: 'Ingresa una descripción',
        text: 'Es necesario incluir la descripción del proyecto',
      });
      return;
    }
    setSubmitting(true);
    try {
      const defenders = [buildDefender(defender1, 'defensor')];
      if (hasSecondDefender) defenders.push(buildDefender(defender2, 'segundo defensor'));
      const judges = [
        buildJudge(judge1, 'el tutor'),
        buildJudge(judge2, 'el presidente del jurado'),
        buildJudge(judge3, 'el jurado principal'),
      ];
      const result = await createRoom({
        title: title.trim(),
        description: description.trim(),
        defenders,
        judges,
      });
      await Swal.fire({
        position: 'top-end',
        icon: 'success',
        title: result.code,
        text: 'Este es el código de la sala',
        showConfirmButton: false,
        timer: 10000,
      });
      reset();
      onCreated(result.code);
      onClose();
    } catch (error) {
      await Swal.fire({
        icon: 'error',
        title: 'Error',
        text: error instanceof Error ? error.message : 'No se pudo crear la sala',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <Modal
      title="Configura la sala"
      onClose={onClose}
      fullscreen
      footer={
        <>
          <button type="button" className="btn btn-success" disabled={submitting} onClick={() => void handleSubmit()}>
            {submitting ? 'Creando...' : 'Crear'}
          </button>
          <button type="button" className="btn btn-outline-danger" onClick={onClose}>
            Cerrar
          </button>
        </>
      }
    >
      <div className="card bg-light" style={{ border: '3px solid #860000' }}>
        <div className="card-body row">
          <div className="col">
            <h3>Ingresa los datos del trabajo especial de grado:</h3>
            <div className="input-group mb-1 mt-1">
              <span className="input-group-text">Título</span>
              <input
                type="text"
                className="form-control"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </div>
            <div className="input-group mb-1 mt-1">
              <span className="input-group-text">Descripción</span>
              <textarea
                className="form-control"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              ></textarea>
            </div>

            <DefenderFields
              legend="Datos del defensor"
              form={defender1}
              careers={careers}
              onChange={setDefender1}
              onLookup={() => void findDefender(defender1, setDefender1)}
            />

            <div className="form-check form-switch mt-2">
              <input
                className="form-check-input"
                type="checkbox"
                id="second-defender"
                checked={hasSecondDefender}
                onChange={(event) => setHasSecondDefender(event.target.checked)}
              />
              <label className="form-check-label" htmlFor="second-defender">
                <h5>Segundo Defensor</h5>
              </label>
            </div>
            {hasSecondDefender ? (
              <DefenderFields
                legend="Datos del segundo defensor"
                form={defender2}
                careers={careers}
                onChange={setDefender2}
                onLookup={() => void findDefender(defender2, setDefender2)}
              />
            ) : null}
          </div>

          <div className="col" style={{ borderLeft: '3px solid #860000' }}>
            <h4 className="text-center">Datos del jurado asignado</h4>
            <JudgeFields
              legend="Tutor"
              form={judge1}
              onChange={setJudge1}
              onLookup={() => void findJudge(judge1, setJudge1)}
            />
            <JudgeFields
              legend="Presidente del Jurado"
              form={judge2}
              onChange={setJudge2}
              onLookup={() => void findJudge(judge2, setJudge2)}
            />
            <JudgeFields
              legend="Jurado Principal"
              form={judge3}
              onChange={setJudge3}
              onLookup={() => void findJudge(judge3, setJudge3)}
            />
          </div>
        </div>
      </div>
    </Modal>
  );
}

interface DefenderFieldsProps {
  legend: string;
  form: DefenderFormState;
  careers: Career[];
  onChange: (next: DefenderFormState) => void;
  onLookup: () => void;
}

function DefenderFields({ legend, form, careers, onChange, onLookup }: DefenderFieldsProps) {
  const found = form.id !== null;
  return (
    <div>
      <h5>{legend}</h5>
      <div className="input-group mb-1 mt-1">
        <span className="input-group-text">Correo</span>
        <input
          type="text"
          className="form-control form-control-sm"
          placeholder="Ingresa el correo institucional sin el @"
          value={form.emailLocal}
          onChange={(event) => onChange({ ...form, emailLocal: event.target.value, id: null })}
        />
        <span className="input-group-text">@uvm.edu.ve</span>
        <button className="btn btn-outline-primary" type="button" onClick={onLookup}>
          Buscar
        </button>
      </div>
      <div className="input-group mb-1 mt-1">
        <span className="input-group-text">Nombre</span>
        <input
          type="text"
          className="form-control form-control-sm"
          placeholder="Ingresa el nombre del defensor"
          value={form.firstName}
          disabled={found}
          onChange={(event) => onChange({ ...form, firstName: event.target.value })}
        />
        <span className="input-group-text">Apellido</span>
        <input
          type="text"
          className="form-control form-control-sm"
          placeholder="Ingresa el apellido del defensor"
          value={form.lastName}
          disabled={found}
          onChange={(event) => onChange({ ...form, lastName: event.target.value })}
        />
      </div>
      <div className="input-group mb-1 mt-1">
        <span className="input-group-text">Cédula</span>
        <input
          type="text"
          className="form-control form-control-sm"
          placeholder="Ingresa la cédula sin puntos Ejm:28002611"
          value={form.idCard}
          disabled={found}
          onChange={(event) => onChange({ ...form, idCard: event.target.value })}
        />
      </div>
      <div className="input-group mb-1 mt-1">
        <span className="input-group-text">Carrera</span>
        <select
          className="form-select form-select-sm"
          value={form.careerId}
          disabled={found}
          onChange={(event) => onChange({ ...form, careerId: event.target.value })}
        >
          <option value="">Selecciona...</option>
          {careers.map((career) => (
            <option key={career.id} value={career.id}>
              {career.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

interface JudgeFieldsProps {
  legend: string;
  form: JudgeFormState;
  onChange: (next: JudgeFormState) => void;
  onLookup: () => void;
}

function JudgeFields({ legend, form, onChange, onLookup }: JudgeFieldsProps) {
  const found = form.id !== null;
  return (
    <div>
      <h5>{legend}</h5>
      <div className="input-group mb-1 mt-1">
        <span className="input-group-text">Correo</span>
        <input
          type="text"
          className="form-control form-control-sm"
          placeholder="Ingresa el correo institucional sin el @"
          value={form.emailLocal}
          onChange={(event) => onChange({ ...form, emailLocal: event.target.value, id: null })}
        />
        <span className="input-group-text">@uvm.edu.ve</span>
        <button className="btn btn-outline-primary" type="button" onClick={onLookup}>
          Buscar
        </button>
      </div>
      <div className="input-group mb-3 mt-1">
        <span className="input-group-text">Nombre</span>
        <input
          type="text"
          className="form-control form-control-sm"
          placeholder="Ingresa el nombre"
          value={form.firstName}
          disabled={found}
          onChange={(event) => onChange({ ...form, firstName: event.target.value })}
        />
        <span className="input-group-text">Apellido</span>
        <input
          type="text"
          className="form-control form-control-sm"
          placeholder="Ingresa el apellido"
          value={form.lastName}
          disabled={found}
          onChange={(event) => onChange({ ...form, lastName: event.target.value })}
        />
      </div>
    </div>
  );
}
