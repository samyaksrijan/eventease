param([int]$Port = 8090)
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
python "$Root/server.py" --port $Port
