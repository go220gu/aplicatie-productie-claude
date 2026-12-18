Attribute VB_Name = "modActions"
' Actiuni: Adauga / Sterge / Regenereaza / Reset

Option Explicit

Public Function AddReperFromSelection() As Boolean
    Dim info As SelectionDims
    Dim parsed As ParsedName
    Dim item As ReperItem
    Dim thumb As String
    Dim n As Long
    
    AddReperFromSelection = False
    
    If ActiveDocument Is Nothing Then
        MsgBox "Deschide un document CorelDRAW.", vbExclamation, "Tabel Repere"
        Exit Function
    End If
    
    EnsureStoreInitialized
    
    info = ReadSelectionInfo()
    If Not info.HasSelection Then
        MsgBox info.ErrorMessage, vbExclamation, "Tabel Repere"
        Exit Function
    End If
    
    parsed = ParseObjectName(info.ObjectName)
    If Not parsed.IsValid Then
        MsgBox parsed.ErrorMessage & vbCrLf & vbCrLf & "Nume curent: " & info.ObjectName, _
               vbExclamation, "Tabel Repere"
        Exit Function
    End If
    
    n = NextReperNumber()
    
    ' Copie vector/raster pe layer ascuns (convert la curbe daca e posibil)
    thumb = CaptureSelectionAsThumb(n)
    If Len(thumb) = 0 Then
        MsgBox "Nu am putut copia selectia pentru previzualizare.", vbExclamation, "Tabel Repere"
        Exit Function
    End If
    
    Set item = New ReperItem
    item.Numar = n
    item.Denumire = parsed.Denumire
    item.Material = parsed.Material
    item.Cantitate = parsed.Cantitate
    item.LatimeMm = info.LatimeMm
    item.InaltimeMm = info.InaltimeMm
    item.ThumbPath = thumb
    
    AddReper item
    RebuildTable
    RefreshFormList
    
    AddReperFromSelection = True
End Function

Public Sub RegenerateTable()
    If ActiveDocument Is Nothing Then
        MsgBox "Deschide un document CorelDRAW.", vbExclamation, "Tabel Repere"
        Exit Sub
    End If
    EnsureStoreInitialized
    SaveStoreToDocument
    RebuildTable
    MsgBox "Tabel regenerat (" & gRepere.Count & " repere).", vbInformation, "Tabel Repere"
End Sub

Public Sub DeleteSelectedReper(ByVal numar As Long)
    Dim thumbName As String
    If numar <= 0 Then
        MsgBox "Selecteaza un reper din lista.", vbExclamation, "Tabel Repere"
        Exit Sub
    End If
    
    thumbName = ThumbNameFromNumar(numar)
    DeleteThumbByName thumbName
    
    RemoveReperByNumar numar
    ' Dupa renumerotare, realiniem numele thumb-urilor
    SyncThumbNamesWithRepere
    RebuildTable
    RefreshFormList
End Sub

Public Sub SyncThumbNamesWithRepere()
    Dim r As ReperItem
    Dim expected As String
    EnsureStoreInitialized
    For Each r In gRepere
        expected = ThumbNameFromNumar(r.Numar)
        If r.ThumbPath <> expected Then
            RenameThumb r.ThumbPath, expected
            r.ThumbPath = expected
        End If
    Next r
    SaveStoreToDocument
End Sub

Public Sub ResetEverything()
    Dim ans As VbMsgBoxResult
    ans = MsgBox("Stergi toate reperele si paginile de tabel?", vbYesNo + vbExclamation, "Tabel Repere")
    If ans <> vbYes Then Exit Sub
    
    If Not ActiveDocument Is Nothing Then
        DeleteExistingTablePages ActiveDocument
    End If
    CleanupAllThumbs
    ResetAllData
    RefreshFormList
End Sub

Public Sub ApplyHeaderFromForm(ByVal nrComanda As String, ByVal client As String, ByVal denumire As String)
    gNrComanda = Trim$(nrComanda)
    gClient = Trim$(client)
    gDenumireComanda = Trim$(denumire)
    SaveStoreToDocument
    If Not gRepere Is Nothing Then
        If gRepere.Count > 0 Then RebuildTable
    End If
End Sub
