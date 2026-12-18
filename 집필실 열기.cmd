@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0" || goto :foldererror
py -3 -c "import sys; sys.exit(sys.version_info < (3, 9))" >nul 2>&1
if not errorlevel 1 goto :pystart
python -c "import sys; sys.exit(sys.version_info < (3, 9))" >nul 2>&1
if not errorlevel 1 goto :pythonstart
echo Python 3.9 이상이 필요합니다. https://www.python.org/downloads/ 에서 설치한 뒤 다시 실행하세요.
echo 설치할 때 Add Python to PATH를 선택하세요.
pause
popd
exit /b 1
:pystart
py -3 -X utf8 server.py
goto :done
:pythonstart
python -X utf8 server.py
:done
if errorlevel 1 pause
popd
exit /b
:foldererror
echo 압축을 모두 풀고 집필실 폴더에서 다시 시작하세요.
pause
exit /b 1
