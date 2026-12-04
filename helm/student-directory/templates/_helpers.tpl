{{- define "student-directory.name" -}}
student-directory
{{- end }}

{{- define "student-directory.labels" -}}
app.kubernetes.io/name: {{ include "student-directory.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
helm.sh/chart: {{ .Chart.Name }}-{{ .Chart.Version | replace "+" "_" }}
{{- end }}
