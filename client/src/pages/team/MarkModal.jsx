import { put } from '../../lib/api.js';
import { clock24 } from '../../lib/format.js';
import { FormModal } from '../../components/ui.jsx';

const FIELDS = [
  {
    name: 'status',
    label: 'Status',
    type: 'select',
    required: true,
    options: [
      ['present', 'Present'],
      ['half', 'Half day'],
      ['leave', 'Leave'],
      ['absent', 'Absent'],
    ],
  },
  { name: 'note', label: 'Note' },
  { name: 'checkIn', label: 'Check-in time', type: 'time' },
  { name: 'checkOut', label: 'Check-out time', type: 'time' },
];

export default function MarkModal({ person, day, record, onClose, onSaved }) {
  return (
    <FormModal
      title={`${person.name}, ${day}`}
      fields={FIELDS}
      initial={{
        status: record?.status || 'present',
        note: record?.note || '',
        checkIn: clock24(record?.check_in),
        checkOut: clock24(record?.check_out),
      }}
      onClose={onClose}
      onSubmit={async (values) => {
        await put('/attendance', { ...values, staffId: person.id, day });
        onSaved();
      }}
    />
  );
}
