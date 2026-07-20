#!/usr/bin/env python3
import os
import shutil
import subprocess
import sys
from pathlib import Path

APP_NAME = "BOSS TONE STUDIO Extended"
DESKTOP_FILE = "boss-tone-studio-extended.desktop"

def find_project_root():
    root = Path(__file__).resolve().parent
    pywebview = root / "pywebview"
    if pywebview.is_dir() and (pywebview / "main.py").is_file():
        return pywebview
    if (root / "main.py").is_file():
        return root
    return None

def detect_icon(project_root):
    for p in [
        project_root / "html" / "images" / "bts_logo.png",
        project_root / "logo.png",
        project_root.parent / "logo.png",
    ]:
        if p.is_file():
            return p
    return None

def icon_filename():
    return "boss-tone-studio-extended.png"

def install_icon(icon_path):
    sizes = {48: 48, 128: 128, 256: 256}
    installed = []
    for size in sizes.values():
        dst_dir = Path(f"/usr/share/icons/hicolor/{size}x{size}/apps")
        dst_dir.mkdir(parents=True, exist_ok=True)
        dst = dst_dir / icon_filename()
        subprocess.run(
            ["convert", str(icon_path), "-resize", f"{size}x{size}", str(dst)],
            check=False, capture_output=True,
        )
        if dst.is_file():
            installed.append(dst)
    if not installed:
        dst_dir = Path("/usr/share/pixmaps")
        dst_dir.mkdir(parents=True, exist_ok=True)
        dst = dst_dir / icon_filename()
        shutil.copy2(icon_path, dst)
        installed.append(dst)
    return installed

def desktop_content(project_root, icon_name):
    exec_path = project_root / "main.py"
    return f"""[Desktop Entry]
Name={APP_NAME}
Comment=Control your BOSS Katana amplifier
Exec=python3 "{exec_path}"
Icon={icon_name}
Terminal=false
Type=Application
Categories=AudioVideo;Audio;
StartupNotify=true
"""

def install():
    print(f"  {APP_NAME}")
    print("  =========================")

    project_root = find_project_root()
    if not project_root:
        print("  ERROR: no se encuentra pywebview/main.py")
        sys.exit(1)
    print(f"  Proyecto: {project_root}")

    icon_path = detect_icon(project_root)
    if icon_path:
        print(f"  Icono: {icon_path.name}")
    else:
        print("  AVISO: no se encontró logo.png, se usará icono genérico")

    if os.geteuid() != 0:
        print("\n  Se necesita sudo para copiar los archivos al sistema.\n")
        args = ["sudo", sys.executable, __file__]
        if icon_path:
            args.extend(["--icon", str(icon_path)])
        args.extend(["--project", str(project_root)])
        os.execvp("sudo", args)

    icon_name = icon_filename()
    if icon_path:
        icons = install_icon(icon_path)
        print(f"  Iconos instalados: {len(icons)}")
        subprocess.run(["gtk-update-icon-cache", "-f", "-q", "/usr/share/icons/hicolor"], check=False)
    else:
        icon_name = "applications-graphics"

    desktop = desktop_content(project_root, icon_name)
    dest = Path("/usr/share/applications") / DESKTOP_FILE
    dest.write_text(desktop, encoding="utf-8")
    dest.chmod(0o644)
    print(f"  .desktop: {dest}")

    print("\n  ✅ Instalación completada.")
    print("  Busca 'BOSS TONE STUDIO Extended' en el menú.")

if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--icon", help="ruta del icono")
    parser.add_argument("--project", help="ruta del proyecto")
    args = parser.parse_args()

    if args.project:
        project_root = Path(args.project)
        icon_path = Path(args.icon) if args.icon else None

        icon_name = icon_filename()
        if icon_path:
            install_icon(icon_path)
            subprocess.run(["gtk-update-icon-cache", "-f", "-q", "/usr/share/icons/hicolor"], check=False)
        else:
            icon_name = "applications-graphics"

        desktop = desktop_content(project_root, icon_name)
        dest = Path("/usr/share/applications") / DESKTOP_FILE
        dest.write_text(desktop, encoding="utf-8")
        dest.chmod(0o644)
        print("  ✅ Instalación completada.")
    else:
        install()
