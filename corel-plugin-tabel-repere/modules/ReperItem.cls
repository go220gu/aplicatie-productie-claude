VERSION 1.0 CLASS
BEGIN
  MultiUse = -1  'True
END
Attribute VB_Name = "ReperItem"
Attribute VB_GlobalNameSpace = False
Attribute VB_Creatable = False
Attribute VB_PredeclaredId = False
Attribute VB_Exposed = False
Option Explicit

Public Numar As Long
Public Denumire As String
Public Material As String
Public Cantitate As String
Public LatimeMm As Double
Public InaltimeMm As Double
Public ThumbPath As String

Public Function DimensiuneText() As String
    DimensiuneText = Format$(LatimeMm, "0.0") & " x " & Format$(InaltimeMm, "0.0") & " mm"
End Function

Public Function Serialize() As String
    Serialize = CStr(Numar) & Chr$(1) & _
                Denumire & Chr$(1) & _
                Material & Chr$(1) & _
                Cantitate & Chr$(1) & _
                CStr(LatimeMm) & Chr$(1) & _
                CStr(InaltimeMm) & Chr$(1) & _
                ThumbPath
End Function

Public Sub Deserialize(ByVal raw As String)
    Dim parts() As String
    parts = Split(raw, Chr$(1))
    If UBound(parts) < 6 Then Exit Sub
    Numar = CLng(Val(parts(0)))
    Denumire = parts(1)
    Material = parts(2)
    Cantitate = parts(3)
    LatimeMm = CDbl(Val(parts(4)))
    InaltimeMm = CDbl(Val(parts(5)))
    ThumbPath = parts(6)
End Sub
