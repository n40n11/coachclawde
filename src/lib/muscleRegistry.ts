export const MUSCLE_IDS = [
  'pectoralis_upper',
  'pectoralis_lower',
  'deltoid_anterior',
  'deltoid_lateral',
  'deltoid_posterior',
  'biceps',
  'brachialis',
  'triceps',
  'forearm_flexors',
  'forearm_extensors',
  'trapezius_upper',
  'trapezius_middle',
  'trapezius_lower',
  'latissimus_dorsi',
  'rhomboids',
  'erector_spinae',
  'rectus_abdominis',
  'obliques',
  'serratus_anterior',
  'gluteus_maximus',
  'gluteus_medius',
  'quadriceps',
  'hamstrings',
  'adductors',
  'hip_flexors',
  'gastrocnemius',
  'soleus',
  'tibialis_anterior',
] as const

export type MuscleId = (typeof MUSCLE_IDS)[number]

export type MuscleRegion = 'Chest' | 'Shoulders' | 'Arms' | 'Back' | 'Core' | 'Hips' | 'Legs'

export const MUSCLE_REGIONS: MuscleRegion[] = ['Chest', 'Shoulders', 'Arms', 'Back', 'Core', 'Hips', 'Legs']

export interface MuscleDef {
  id: MuscleId
  name: string
  anatomical: string
  region: MuscleRegion
  onModel: boolean
}

const def = (id: MuscleId, name: string, anatomical: string, region: MuscleRegion, onModel = true): MuscleDef => ({
  id, name, anatomical, region, onModel,
})

export const MUSCLES: MuscleDef[] = [
  def('pectoralis_upper', 'Upper chest', 'Pectoralis major, clavicular head', 'Chest'),
  def('pectoralis_lower', 'Mid/lower chest', 'Pectoralis major, sternocostal head', 'Chest'),
  def('deltoid_anterior', 'Front delts', 'Anterior deltoid', 'Shoulders'),
  def('deltoid_lateral', 'Side delts', 'Lateral deltoid', 'Shoulders'),
  def('deltoid_posterior', 'Rear delts', 'Posterior deltoid', 'Shoulders'),
  def('biceps', 'Biceps', 'Biceps brachii', 'Arms'),
  def('brachialis', 'Brachialis', 'Brachialis', 'Arms'),
  def('triceps', 'Triceps', 'Triceps brachii', 'Arms'),
  def('forearm_flexors', 'Forearm flexors', 'Forearm flexor group', 'Arms'),
  def('forearm_extensors', 'Forearm extensors', 'Forearm extensor group', 'Arms'),
  def('trapezius_upper', 'Upper traps', 'Trapezius, descending part', 'Back'),
  def('trapezius_middle', 'Middle traps', 'Trapezius, transverse part', 'Back'),
  def('trapezius_lower', 'Lower traps', 'Trapezius, ascending part', 'Back'),
  def('latissimus_dorsi', 'Lats', 'Latissimus dorsi', 'Back'),
  def('rhomboids', 'Rhomboids', 'Rhomboid major and minor', 'Back', false),
  def('erector_spinae', 'Spinal erectors', 'Erector spinae', 'Back'),
  def('rectus_abdominis', 'Abs', 'Rectus abdominis', 'Core'),
  def('obliques', 'Obliques', 'External oblique', 'Core'),
  def('serratus_anterior', 'Serratus', 'Serratus anterior', 'Core'),
  def('gluteus_maximus', 'Glutes', 'Gluteus maximus', 'Hips'),
  def('gluteus_medius', 'Side glutes', 'Gluteus medius and minimus', 'Hips'),
  def('hip_flexors', 'Hip flexors', 'Iliopsoas', 'Hips'),
  def('adductors', 'Adductors', 'Hip adductor group', 'Hips'),
  def('quadriceps', 'Quads', 'Quadriceps femoris', 'Legs'),
  def('hamstrings', 'Hamstrings', 'Hamstring group', 'Legs'),
  def('gastrocnemius', 'Calves', 'Gastrocnemius', 'Legs'),
  def('soleus', 'Soleus', 'Soleus', 'Legs'),
  def('tibialis_anterior', 'Shins', 'Tibialis anterior', 'Legs'),
]

const BY_ID = new Map(MUSCLES.map((m) => [m.id, m]))

export function muscleDef(id: MuscleId): MuscleDef {
  return BY_ID.get(id)!
}

export function isMuscleId(value: string): value is MuscleId {
  return BY_ID.has(value as MuscleId)
}
