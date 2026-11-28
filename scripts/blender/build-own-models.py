"""
生成「编程冒险岛」自有的低多边形 3D 模型，导出成 glb。

为什么自己建模：
    polyfork 的模型授权允许免费商用、无需署名，但**明确禁止再分发模型本身**，
    所以它们只能躺在 .gitignore 里 —— 换台机器就得重新下载，也没法改造。
    自己做的模型是我们自己的：可以进仓库、可以版本化、可以随时升级造型。

设计取向：
    低多边形 + 平面着色（low-poly / flat shading），跟 3D 探索场景里
    polyfork 那套「参数化低模」是同一种画风，混在一起不会突兀。

用法：
    blender --background --factory-startup --python scripts/blender/build-own-models.py

输出：
    public/assets/models/*.glb
"""

import math
import os
import sys

import bpy
from mathutils import Vector

# ---------------------------------------------------------------- 路径

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(REPO_ROOT, "public", "assets", "models")

# 调色板：跟游戏里「编程岛」的青蓝 + 暖橙统一
PALETTE = {
    "stone": (0.38, 0.40, 0.46, 1.0),
    "stone_dark": (0.24, 0.26, 0.32, 1.0),
    "glow_cyan": (0.35, 0.90, 0.95, 1.0),
    "glow_amber": (1.00, 0.72, 0.28, 1.0),
    "glow_green": (0.45, 0.95, 0.55, 1.0),
    "metal": (0.30, 0.33, 0.40, 1.0),
    "bark": (0.34, 0.26, 0.20, 1.0),
    "leaf": (0.30, 0.70, 0.45, 1.0),
}


# ---------------------------------------------------------------- 基础工具


def reset_scene():
    """清空场景（--factory-startup 已经是空的，这里保底）。"""
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in bpy.data.meshes:
        if block.users == 0:
            bpy.data.meshes.remove(block)


def make_material(name, color, emission_strength=0.0, emission_color=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = 0.75
    if "Metallic" in bsdf.inputs:
        bsdf.inputs["Metallic"].default_value = 0.0
    if emission_strength > 0.0:
        emit = emission_color or color
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = emit
            bsdf.inputs["Emission Strength"].default_value = emission_strength
        elif "Emission" in bsdf.inputs:
            bsdf.inputs["Emission"].default_value = emit
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    mat.diffuse_color = color
    return mat


def assign(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)


def flat_shade(obj):
    for poly in obj.data.polygons:
        poly.use_smooth = False


def join(objects, name):
    """把一组物体合成一个，导出时就是一个独立的 glb。"""
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    result = bpy.context.view_layer.objects.active
    result.name = name
    result.data.name = f"{name}_mesh"
    flat_shade(result)
    return result


def export_glb(obj, filename):
    os.makedirs(OUT_DIR, exist_ok=True)
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
    )
    size_kb = os.path.getsize(path) / 1024
    print(f"[own-models] exported {filename} ({size_kb:.1f} KB)")


def cube(name, location, scale, mat, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(location=location, rotation=rotation)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    assign(obj, mat)
    flat_shade(obj)
    return obj


def cylinder(name, location, radius, depth, mat, vertices=8, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(
        location=location, rotation=rotation, vertices=vertices, radius=radius, depth=depth
    )
    obj = bpy.context.active_object
    obj.name = name
    assign(obj, mat)
    flat_shade(obj)
    return obj


def cone(name, location, radius1, radius2, depth, mat, vertices=6, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(
        location=location,
        rotation=rotation,
        vertices=vertices,
        radius1=radius1,
        radius2=radius2,
        depth=depth,
    )
    obj = bpy.context.active_object
    obj.name = name
    assign(obj, mat)
    flat_shade(obj)
    return obj


def ico(name, location, radius, mat, subdivisions=1):
    bpy.ops.mesh.primitive_ico_sphere_add(location=location, subdivisions=subdivisions, radius=radius)
    obj = bpy.context.active_object
    obj.name = name
    assign(obj, mat)
    flat_shade(obj)
    return obj


def torus(name, location, major_radius, minor_radius, mat, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(
        location=location,
        rotation=rotation,
        major_radius=major_radius,
        minor_radius=minor_radius,
        major_segments=12,
        minor_segments=6,
    )
    obj = bpy.context.active_object
    obj.name = name
    assign(obj, mat)
    flat_shade(obj)
    return obj


# ---------------------------------------------------------------- 模型


def build_data_monolith(mats):
    """数据石碑：底座 + 锥形碑身 + 环绕的发光符文环 + 顶上的数据晶体。"""
    parts = []

    # 底座：两级台阶
    parts.append(cube("base_lower", (0, 0, 0.12), (0.95, 0.95, 0.24), mats["stone_dark"]))
    parts.append(cube("base_upper", (0, 0, 0.40), (0.72, 0.72, 0.18), mats["stone"]))

    # 碑身：下粗上细的方尖碑
    parts.append(cone("shaft", (0, 0, 1.55), 0.46, 0.30, 2.10, mats["stone"], vertices=4, rotation=(0, math.pi / 4, 0)))

    # 符文环：三道，斜着绕
    for i, (height, tilt, scale) in enumerate(
        [(0.95, 0.0, 1.0), (1.45, 0.42, 0.86), (1.95, -0.34, 0.72)]
    ):
        parts.append(
            torus(
                f"rune_ring_{i}",
                (0, 0, height),
                0.62 * scale,
                0.045,
                mats["glow_cyan"],
                rotation=(tilt, tilt * 0.5, i * 0.7),
            )
        )

    # 顶部晶体
    parts.append(ico("core", (0, 0, 2.78), 0.30, mats["glow_amber"], subdivisions=1))
    parts.append(cone("core_spire", (0, 0, 3.05), 0.16, 0.0, 0.36, mats["glow_amber"], vertices=5))

    return join(parts, "data_monolith")


def build_terminal(mats):
    """老式终端机：给「编程岛」一点复古味。"""
    parts = []

    # 机身
    parts.append(cube("body", (0, 0, 0.55), (0.62, 0.45, 0.55), mats["metal"]))
    # 屏幕外壳 + 屏幕
    parts.append(cube("screen_frame", (0, 0.02, 0.98), (0.50, 0.06, 0.36), mats["stone_dark"]))
    parts.append(cube("screen", (0, -0.02, 0.98), (0.42, 0.03, 0.28), mats["glow_green"]))
    # 键盘
    parts.append(cube("keyboard", (0, -0.34, 0.40), (0.58, 0.24, 0.05), mats["stone_dark"]))
    # 指示灯
    parts.append(ico("led", (0.24, -0.20, 0.86), 0.055, mats["glow_amber"], subdivisions=1))

    return join(parts, "retro_terminal")


def build_binary_lamp(mats):
    """二叉树灯：树干 + 递归生长的分枝 + 发光叶子。

    分枝本身就是一棵二叉树 —— 跟数据结构课对上，摆在学习区里刚好合适。
    """
    parts = []

    def branch(origin, direction, length, radius, depth):
        end = origin + direction * length
        mid = origin + direction * (length * 0.5)
        parts.append(
            cylinder(
                f"branch_{len(parts)}",
                (mid.x, mid.y, mid.z),
                radius,
                length,
                mats["bark"],
                vertices=6,
                # 圆柱默认沿 +Z，用 track quat 把它转到目标方向
                rotation=direction.to_track_quat("Z", "Y").to_euler(),
            )
        )
        if depth == 0:
            parts.append(ico(f"leaf_{len(parts)}", (end.x, end.y, end.z), radius * 2.6, mats["leaf"], subdivisions=1))
            return
        # 向左右各分一支
        for sign in (-1, 1):
            next_dir = Vector(
                (
                    direction.x * 0.72,
                    direction.y * 0.72 + sign * 0.42,
                    direction.z * 0.82 + 0.12,
                )
            ).normalized()
            branch(end, next_dir, length * 0.68, radius * 0.62, depth - 1)

    branch(Vector((0, 0, 0)), Vector((0, 0, 1)), 0.85, 0.11, 3)

    # 树根底座
    parts.append(cone("root_base", (0, 0, 0.10), 0.34, 0.24, 0.24, mats["stone_dark"], vertices=6))

    return join(parts, "binary_lamp")


# ---------------------------------------------------------------- 主流程


def main():
    print(f"[own-models] Blender {bpy.app.version_string}")
    reset_scene()

    mats = {
        "stone": make_material("own_stone", PALETTE["stone"]),
        "stone_dark": make_material("own_stone_dark", PALETTE["stone_dark"]),
        "glow_cyan": make_material("own_glow_cyan", PALETTE["glow_cyan"], emission_strength=2.2),
        "glow_amber": make_material("own_glow_amber", PALETTE["glow_amber"], emission_strength=2.0),
        "glow_green": make_material("own_glow_green", PALETTE["glow_green"], emission_strength=1.6),
        "metal": make_material("own_metal", PALETTE["metal"]),
        "bark": make_material("own_bark", PALETTE["bark"]),
        "leaf": make_material("own_leaf", PALETTE["leaf"]),
    }

    builders = [
        (build_data_monolith, "data_monolith.glb"),
        (build_terminal, "retro_terminal.glb"),
        (build_binary_lamp, "binary_lamp.glb"),
    ]

    for builder, filename in builders:
        reset_scene()
        obj = builder(mats)
        export_glb(obj, filename)

    print("[own-models] done")
    sys.stdout.flush()


if __name__ == "__main__":
    main()
