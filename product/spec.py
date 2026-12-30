"""Spesifikasi dimensi node grid Agnitra AGN-N1 (satuan mm, z = 0 di permukaan tanah).

Satu sumber dimensi untuk model Blender (blender_node.py) dan gambar teknik LibreCAD (cad_drawing.py).
Desain tanpa laser: node hanya sensor; lokasi titik api ditentukan dengan triangulasi antar-node dalam grid.
Angka di sini adalah dimensi desain (belum prototipe/uji).
"""

MODEL = 'AGN-N1'
NAME = 'Agnitra Grid Node'

# Tiang utama (pipa galvanis)
MAST_D = 48.3          # diameter luar
MAST_H = 2200          # tinggi di atas tanah
ANCHOR_L = 800         # angkur heliks di bawah tanah
ANCHOR_HELIX_D = 200   # diameter daun heliks

# Panel surya 20 W
PV_W, PV_H, PV_T = 540, 350, 25
PV_TILT_DEG = 15       # dekat khatulistiwa
PV_Z = MAST_H + 40     # pusat panel

# Antena LoRa
ANT_L = 400
ANT_D = 12

# Kotak kendali IP67 (MCU, LoRa, baterai LiFePO4, BMS)
BOX_W, BOX_H, BOX_D = 250, 200, 120
BOX_Z = 1500           # pusat kotak
LED_D = 12             # LED status di muka kotak

# Pelindung sensor udara (louver): suhu & kelembapan udara (+ gas CO/CH4 opsional)
SHIELD_D, SHIELD_H, SHIELD_PLATES = 120, 160, 7
SHIELD_Z = 1150
SHIELD_ARM = 180       # panjang lengan dari sumbu tiang

# Probe multi-kedalaman (tabung fiberglass) — terpisah dari tiang
PROBE_OFFSET = 350     # jarak sumbu probe dari sumbu tiang (arah +X)
PROBE_D = 32
PROBE_ABOVE = 150
PROBE_BELOW = 1100
SENSOR_DEPTHS = [0, -300, -600, -1000]   # termistor
MOISTURE_DEPTH = -300                     # sensor kelembapan kapasitif
SENSOR_RING_D, SENSOR_RING_H = 36, 20

# Sumur muka air tanah (PVC berlubang + transduser tekanan)
WELL_OFFSET = -350     # arah -X
WELL_D = 50
WELL_ABOVE = 150
WELL_BELOW = 1200

PARTS = [
    ('1', 'Mast, galvanised steel tube Ø48.3 × 2.6', '1'),
    ('2', 'Helical ground anchor, Ø200 helix, L 800', '1'),
    ('3', 'Solar panel 20 W, 540 × 350 × 25, tilt 15°', '1'),
    ('4', 'LoRa antenna, 868/923 MHz, L 400', '1'),
    ('5', 'Control box IP67 250 × 200 × 120 (MCU, LoRa, LiFePO4, BMS)', '1'),
    ('6', 'Status LED Ø12 (Normal / Waspada / Siaga / Awas)', '1'),
    ('7', 'Louvered air-sensor shield Ø120 (air T/RH; CO/CH4 optional)', '1'),
    ('8', 'Multi-depth probe, fibreglass Ø32, L 1250', '1'),
    ('9', 'Temperature sensors at 0 / −300 / −600 / −1000 mm', '4'),
    ('10', 'Capacitive peat-moisture sensor at −300 mm', '1'),
    ('11', 'Water-table well, perforated PVC Ø50, L 1350, pressure transducer', '1'),
]
