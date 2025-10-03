PITCH_CLASS_NAMES_SHARP = [
    "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"
]


def pc_name(pc: int) -> str:
    return PITCH_CLASS_NAMES_SHARP[pc % 12]


def T(pc: int, n: int) -> int:
    return (pc + (n % 12)) % 12


def I(pc: int, n: int = 0) -> int:
    return (-pc + (n % 12)) % 12


def reflect(pc: int, axis_pc: int) -> int:
    return (2 * (axis_pc % 12) - (pc % 12)) % 12


def negative_pc(pc: int, axis_pc: int) -> int:
    return reflect(pc, axis_pc)

