Attribute VB_Name = "modParser"
' Parseaza denumirea obiectului: Denumire_Material_Cantitate (din dreapta)
' Citeste dimensiunile selectiei in mm

Option Explicit

Public Type ParsedName
    Denumire As String
    Material As String
    Cantitate As String
    IsValid As Boolean
    ErrorMessage As String
End Type

Public Type SelectionDims
    LatimeMm As Double
    InaltimeMm As Double
    HasSelection As Boolean
    ObjectName As String
    ErrorMessage As String
End Type

' Parsare din dreapta: ultimele 2 underscore-uri delimiteaza campurile
Public Function ParseObjectName(ByVal objectName As String) As ParsedName
    Dim result As ParsedName
    Dim s As String
    Dim p1 As Long, p2 As Long
    Dim i As Long
    
    result.IsValid = False
    s = Trim$(objectName)
    
    If Len(s) = 0 Then
        result.ErrorMessage = "Obiectul selectat nu are denumire. Redenumeste-l: Denumire_Material_Cantitate"
        ParseObjectName = result
        Exit Function
    End If
    
    ' Gaseste penultimul si ultimul '_'
    p2 = InStrRev(s, "_")
    If p2 <= 1 Then
        result.ErrorMessage = "Format invalid. Foloseste: Denumire_Material_Cantitate" & vbCrLf & _
                              "Exemplu: placare fata_Forex 3mm_3buc"
        ParseObjectName = result
        Exit Function
    End If
    
    p1 = InStrRev(s, "_", p2 - 1)
    If p1 < 1 Then
        result.ErrorMessage = "Format invalid. Lipseste al doilea separator '_'." & vbCrLf & _
                              "Foloseste: Denumire_Material_Cantitate"
        ParseObjectName = result
        Exit Function
    End If
    
    result.Denumire = Trim$(Left$(s, p1 - 1))
    result.Material = Trim$(Mid$(s, p1 + 1, p2 - p1 - 1))
    result.Cantitate = Trim$(Mid$(s, p2 + 1))
    
    If Len(result.Denumire) = 0 Or Len(result.Material) = 0 Or Len(result.Cantitate) = 0 Then
        result.ErrorMessage = "Denumirea, materialul si cantitatea nu pot fi goale."
        ParseObjectName = result
        Exit Function
    End If
    
    result.IsValid = True
    ParseObjectName = result
End Function

Public Function ReadSelectionInfo() As SelectionDims
    Dim result As SelectionDims
    Dim sr As ShapeRange
    Dim wDoc As Double, hDoc As Double
    
    result.HasSelection = False
    
    If ActiveDocument Is Nothing Then
        result.ErrorMessage = "Nu exista document activ."
        ReadSelectionInfo = result
        Exit Function
    End If
    
    On Error Resume Next
    Set sr = ActiveSelectionRange
    If sr Is Nothing Or sr.Count = 0 Then
        result.ErrorMessage = "Selecteaza o forma sau un grup de vectori (reperul)."
        ReadSelectionInfo = result
        Exit Function
    End If
    On Error GoTo 0
    
    ' Bounding box al intregii selectii
    wDoc = sr.SizeWidth
    hDoc = sr.SizeHeight
    
    If wDoc <= 0 Or hDoc <= 0 Then
        result.ErrorMessage = "Selectia nu are dimensiuni valide."
        ReadSelectionInfo = result
        Exit Function
    End If
    
    result.LatimeMm = Round(ToMillimeters(wDoc), 1)
    result.InaltimeMm = Round(ToMillimeters(hDoc), 1)
    
    ' Nume: daca e un singur shape, foloseste Name; altfel incearca primul / grup
    On Error Resume Next
    If sr.Count = 1 Then
        result.ObjectName = sr(1).Name
    Else
        ' Preferă numele unui grup daca selectia e un grup
        result.ObjectName = sr(1).Name
        Dim sh As Shape
        For Each sh In sr
            If sh.Type = cdrGroupShape Or sh.Name <> "" Then
                If InStr(sh.Name, "_") > 0 Then
                    result.ObjectName = sh.Name
                    Exit For
                End If
            End If
        Next sh
    End If
    On Error GoTo 0
    
    If Len(Trim$(result.ObjectName)) = 0 Then
        result.ErrorMessage = "Obiectul selectat nu are Name setat in Object Manager." & vbCrLf & _
                              "Redenumeste-l: Denumire_Material_Cantitate"
        ReadSelectionInfo = result
        Exit Function
    End If
    
    result.HasSelection = True
    ReadSelectionInfo = result
End Function

Public Function ToMillimeters(ByVal valueInDocUnits As Double) As Double
    On Error Resume Next
    ToMillimeters = ConvertUnits(valueInDocUnits, ActiveDocument.Unit, cdrMillimeter)
    If Err.Number <> 0 Then
        Err.Clear
        ' Fallback: daca Unit e deja mm
        ToMillimeters = valueInDocUnits
    End If
    On Error GoTo 0
End Function

Public Function FromMillimeters(ByVal valueMm As Double) As Double
    On Error Resume Next
    FromMillimeters = ConvertUnits(valueMm, cdrMillimeter, ActiveDocument.Unit)
    If Err.Number <> 0 Then
        Err.Clear
        FromMillimeters = valueMm
    End If
    On Error GoTo 0
End Function

' Autotest parser - ruleaza din Macro Manager: TestParseObjectName
Public Sub TestParseObjectName()
    Dim p As ParsedName
    Dim msg As String
    
    p = ParseObjectName("placare fata_Forex 3mm_3buc")
    msg = "1) valid=" & p.IsValid & " den='" & p.Denumire & "' mat='" & p.Material & "' qty='" & p.Cantitate & "'" & vbCrLf
    
    p = ParseObjectName("usa_glisanta_HDF 18mm_2buc")
    msg = msg & "2) valid=" & p.IsValid & " den='" & p.Denumire & "' mat='" & p.Material & "' qty='" & p.Cantitate & "'" & vbCrLf
    
    p = ParseObjectName("invalid")
    msg = msg & "3) valid=" & p.IsValid & " (asteptat False)" & vbCrLf
    
    p = ParseObjectName("doar_doua")
    msg = msg & "4) valid=" & p.IsValid & " (asteptat False)"
    
    MsgBox msg, vbInformation, "Test ParseObjectName"
End Sub
