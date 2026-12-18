Attribute VB_Name = "modStore"
' Persistenta date tabel - doar fisier sidecar (evita text vizibil cu path-uri in document)

Option Explicit

Private Const HEADER_SEP As String = "|||"
Private Const LINE_SEP As String = vbCrLf

Public Sub LoadStoreFromDocument()
    Dim raw As String
    Dim lines() As String
    Dim i As Long
    Dim r As ReperItem
    Dim parts() As String
    Dim den As String
    Dim p As Long
    
    EnsureStoreInitialized
    ClearRepereCollection
    
    ' Sterge vechiul shape de date daca exista (causa path-uri in header)
    DeleteLegacyStoreShapes
    
    raw = ReadTextFile(SidecarPath())
    If Len(raw) = 0 Then Exit Sub
    
    raw = Replace(raw, vbCrLf, vbLf)
    raw = Replace(raw, vbCr, vbLf)
    lines = Split(raw, vbLf)
    
    For i = LBound(lines) To UBound(lines)
        If Left$(lines(i), 7) = "HEADER|" Then
            parts = Split(Mid$(lines(i), 8), HEADER_SEP)
            If UBound(parts) >= 0 Then gNrComanda = CleanField(parts(0))
            If UBound(parts) >= 1 Then gClient = CleanField(parts(1))
            If UBound(parts) >= 2 Then
                den = parts(2)
                p = InStr(1, den, "REPER|", vbTextCompare)
                If p > 0 Then den = Left$(den, p - 1)
                gDenumireComanda = CleanField(den)
            End If
        ElseIf Left$(lines(i), 6) = "REPER|" Then
            Set r = New ReperItem
            r.Deserialize Mid$(lines(i), 7)
            If r.Numar > 0 Then
                On Error Resume Next
                gRepere.Add r, "R" & CStr(r.Numar)
                On Error GoTo 0
            End If
        End If
    Next i
End Sub

Public Sub SaveStoreToDocument()
    Dim raw As String
    Dim r As ReperItem
    
    EnsureStoreInitialized
    raw = "HEADER|" & CleanField(gNrComanda) & HEADER_SEP & CleanField(gClient) & HEADER_SEP & CleanField(gDenumireComanda)
    
    For Each r In gRepere
        raw = raw & LINE_SEP & "REPER|" & r.Serialize
    Next r
    
    WriteSidecarFile raw
    DeleteLegacyStoreShapes
End Sub

Private Function CleanField(ByVal s As String) As String
    s = Replace(s, vbCr, "")
    s = Replace(s, vbLf, "")
    CleanField = Trim$(s)
End Function

Public Sub ClearRepereCollection()
    EnsureStoreInitialized
    Do While gRepere.Count > 0
        gRepere.Remove 1
    Loop
End Sub

Public Sub AddReper(ByVal item As ReperItem)
    EnsureStoreInitialized
    On Error Resume Next
    gRepere.Add item, "R" & CStr(item.Numar)
    If Err.Number <> 0 Then
        Err.Clear
        gRepere.Remove "R" & CStr(item.Numar)
        gRepere.Add item, "R" & CStr(item.Numar)
    End If
    On Error GoTo 0
    SaveStoreToDocument
End Sub

Public Sub RemoveReperByNumar(ByVal numar As Long)
    On Error Resume Next
    gRepere.Remove "R" & CStr(numar)
    On Error GoTo 0
    RenumberRepere
    SaveStoreToDocument
End Sub

Public Sub RenumberRepere()
    Dim r As ReperItem
    Dim arr() As ReperItem
    Dim i As Long, n As Long
    
    n = gRepere.Count
    If n = 0 Then Exit Sub
    
    ReDim arr(1 To n)
    i = 1
    For Each r In gRepere
        Set arr(i) = r
        i = i + 1
    Next r
    
    ClearRepereCollection
    For i = 1 To n
        arr(i).Numar = i
        gRepere.Add arr(i), "R" & CStr(i)
    Next i
End Sub

Public Sub ResetAllData()
    ClearRepereCollection
    gNrComanda = ""
    gClient = ""
    gDenumireComanda = ""
    SaveStoreToDocument
    CleanupThumbFiles False
End Sub

Private Sub DeleteLegacyStoreShapes()
    Dim pg As Page
    Dim lyr As Layer
    Dim sh As Shape
    Dim toDel As Collection
    Dim i As Long
    
    If ActiveDocument Is Nothing Then Exit Sub
    Set toDel = New Collection
    
    On Error Resume Next
    For Each pg In ActiveDocument.Pages
        For Each lyr In pg.Layers
            For Each sh In lyr.Shapes
                If sh.Name = "TBL_REP_DATA_STORE" Then toDel.Add sh
            Next sh
            If lyr.Name = "TBL_REP_META" Then
                ' sterge tot ce e pe layer-ul meta
                For Each sh In lyr.Shapes
                    toDel.Add sh
                Next sh
            End If
        Next lyr
    Next pg
    
    For i = 1 To toDel.Count
        toDel(i).Delete
    Next i
    On Error GoTo 0
End Sub

Private Function SidecarPath() As String
    Dim p As String
    SidecarPath = ""
    On Error Resume Next
    If ActiveDocument Is Nothing Then Exit Function
    If Len(ActiveDocument.FilePath) = 0 Then
        SidecarPath = GetThumbFolder() & "\unsaved_document.repere.txt"
        Exit Function
    End If
    p = ActiveDocument.FilePath
    If Right$(p, 1) <> "\" And Right$(p, 1) <> "/" Then p = p & "\"
    SidecarPath = p & ActiveDocument.FileName & ".repere.txt"
    On Error GoTo 0
End Function

Private Sub WriteSidecarFile(ByVal raw As String)
    Dim path As String
    path = SidecarPath()
    If Len(path) = 0 Then Exit Sub
    WriteTextFile path, raw
End Sub

Private Function ReadTextFile(ByVal path As String) As String
    Dim fso As Object, ts As Object
    ReadTextFile = ""
    On Error Resume Next
    Set fso = CreateObject("Scripting.FileSystemObject")
    If Not fso.FileExists(path) Then Exit Function
    Set ts = fso.OpenTextFile(path, 1)
    ReadTextFile = ts.ReadAll
    ts.Close
    On Error GoTo 0
End Function

Private Sub WriteTextFile(ByVal path As String, ByVal content As String)
    Dim fso As Object, ts As Object
    On Error Resume Next
    Set fso = CreateObject("Scripting.FileSystemObject")
    Set ts = fso.CreateTextFile(path, True)
    ts.Write content
    ts.Close
    On Error GoTo 0
End Sub
