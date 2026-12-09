"""Build a small, self-contained USDZ for the AR Quick Look demo.

The USDZ container is an uncompressed ZIP whose file data starts on a
64-byte boundary, matching Apple's packaging expectations.
"""
from pathlib import Path
import struct
import zlib

OUT = Path("assets/models/atlas-orb.usdz")
OUT.parent.mkdir(parents=True, exist_ok=True)

usda = """#usda 1.0
(
    defaultPrim = "Root"
    metersPerUnit = 1
    upAxis = "Y"
    doc = "PWA Atlas orbital core - a simple AR Quick Look demo asset."
)

def Xform "Root"
{
    def Cylinder "Floor"
    {
        double height = 0.02
        double radius = 1.7
        double3 xformOp:translate = (0, -0.01, 0)
        uniform token[] xformOpOrder = ["xformOp:translate"]
        rel material:binding = </Root/Materials/Graphite>
    }

    def Cylinder "Base"
    {
        double height = 0.16
        double radius = 0.92
        double3 xformOp:translate = (0, 0.08, 0)
        uniform token[] xformOpOrder = ["xformOp:translate"]
        rel material:binding = </Root/Materials/Graphite>
    }

    def Sphere "Orb"
    {
        double radius = 0.55
        double3 xformOp:translate = (0, 1.22, 0)
        uniform token[] xformOpOrder = ["xformOp:translate"]
        rel material:binding = </Root/Materials/Lime>
    }

    def Sphere "SatelliteA"
    {
        double radius = 0.10
        double3 xformOp:translate = (0.82, 1.42, 0.22)
        uniform token[] xformOpOrder = ["xformOp:translate"]
        rel material:binding = </Root/Materials/Cyan>
    }

    def Sphere "SatelliteB"
    {
        double radius = 0.07
        double3 xformOp:translate = (-0.74, 0.94, -0.30)
        uniform token[] xformOpOrder = ["xformOp:translate"]
        rel material:binding = </Root/Materials/Cyan>
    }

    def Scope "Materials"
    {
        def Material "Lime"
        {
            token outputs:surface.connect = </Root/Materials/Lime/PreviewSurface.outputs:surface>
            def Shader "PreviewSurface"
            {
                uniform token info:id = "UsdPreviewSurface"
                color3f inputs:diffuseColor = (0.72, 1.0, 0.22)
                float inputs:metallic = 0.55
                float inputs:roughness = 0.22
                color3f inputs:emissiveColor = (0.10, 0.20, 0.01)
                token outputs:surface
            }
        }

        def Material "Cyan"
        {
            token outputs:surface.connect = </Root/Materials/Cyan/PreviewSurface.outputs:surface>
            def Shader "PreviewSurface"
            {
                uniform token info:id = "UsdPreviewSurface"
                color3f inputs:diffuseColor = (0.35, 0.96, 0.86)
                float inputs:metallic = 0.35
                float inputs:roughness = 0.25
                color3f inputs:emissiveColor = (0.02, 0.15, 0.12)
                token outputs:surface
            }
        }

        def Material "Graphite"
        {
            token outputs:surface.connect = </Root/Materials/Graphite/PreviewSurface.outputs:surface>
            def Shader "PreviewSurface"
            {
                uniform token info:id = "UsdPreviewSurface"
                color3f inputs:diffuseColor = (0.035, 0.04, 0.045)
                float inputs:metallic = 0.2
                float inputs:roughness = 0.55
                token outputs:surface
            }
        }
    }
}
"""

name = b"atlas-orb.usda"
data = usda.encode("utf-8")
crc = zlib.crc32(data) & 0xFFFFFFFF

# Local file header + name; pad with a valid extra field so data is 64-byte aligned.
base = 30 + len(name)
pad = (64 - (base % 64)) % 64
if pad and pad < 4:
    pad += 64
extra = b""
if pad:
    extra = struct.pack("<HH", 0x0000, pad - 4) + b"\x00" * (pad - 4)
data_offset = base + len(extra)
assert data_offset % 64 == 0, data_offset

local = struct.pack(
    "<IHHHHHIIIHH",
    0x04034B50, 20, 0, 0, 0, 0, crc, len(data), len(data), len(name), len(extra)
) + name + extra + data

central_offset = len(local)
central = struct.pack(
    "<IHHHHHHIIIHHHHHII",
    0x02014B50, 20, 20, 0, 0, 0, 0, crc, len(data), len(data),
    len(name), 0, 0, 0, 0, 0, 0
) + name

eocd = struct.pack(
    "<IHHHHIIH",
    0x06054B50, 0, 0, 1, 1, len(central), central_offset, 0
)

OUT.write_bytes(local + central + eocd)
print(f"wrote {OUT} ({OUT.stat().st_size} bytes, data offset {data_offset % 64} mod 64)")
