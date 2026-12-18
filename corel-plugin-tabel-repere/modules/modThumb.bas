Attribute VB_Name = "modThumb"
' Thumbnail = copie pe layer cache (aceeasi pagina), apoi Duplicate + Stretch in celula

Option Explicit

Private Const THUMB_LAYER As String = "TBL_REP_THUMBS"
Private Const THUMB_PREFIX As String = "TBL_THUMB_"

Public Function ThumbNameFromNumar(ByVal n As Long) As String
    ThumbNameFromNumar = THUMB_PREFIX & Format$(n, "0000")
End Function

' Cache 1:1 pe layer ascuns, pe pagina ACTIVA (aceeasi cu desenul/tabelul)
Public Function CaptureSelectionAsThumb(ByVal reperNumar As Long) As String
    Dim thumbName As String
    Dim lyr As Layer
    Dim s As Shape
    Dim pg As Page
    Dim beforeCount As Long
    Dim sr As ShapeRange
    
    CaptureSelectionAsThumb = ""
    If ActiveDocument Is Nothing Then Exit Function
    
    On Error Resume Next
    Set sr = ActiveSelectionRange
    If sr Is Nothing Or sr.Count = 0 Then Exit Function
    Set pg = ActivePage
    On Error GoTo 0
    If pg Is Nothing Then Exit Function
    
    thumbName = ThumbNameFromNumar(reperNumar)
    DeleteThumbByName thumbName
    
    ActiveSelection.Copy
    
    Set lyr = GetOrCreateThumbLayer(pg)
    
    On Error Resume Next
    lyr.Visible = True
    lyr.Editable = True
    lyr.Activate
    beforeCount = lyr.Shapes.Count
    lyr.Paste
    
    If lyr.Shapes.Count > beforeCount Then
        Set s = lyr.Shapes(lyr.Shapes.Count)
    Else
        Set s = ActiveSelection(1)
    End If
    On Error GoTo 0
    
    If s Is Nothing Then
        On Error Resume Next
        lyr.Visible = False
        Exit Function
    End If
    
    s.Name = thumbName
    ConvertShapeTreeToCurves s
    
    ' Parcare langa, in afara zonei vizibile tipice (tot pe aceeasi pagina)
    On Error Resume Next
    s.CenterX = -120
    s.CenterY = 120
    lyr.Visible = False
    On Error GoTo 0
    
    CaptureSelectionAsThumb = thumbName
End Function

Private Sub ConvertShapeTreeToCurves(ByVal s As Shape)
    Dim i As Long
    On Error Resume Next
    If s.Type = cdrGroupShape Then
        For i = 1 To s.Shapes.Count
            ConvertShapeTreeToCurves s.Shapes(i)
        Next i
    End If
    s.ConvertToCurves
    On Error GoTo 0
End Sub

' Duplicate pe aceeasi pagina + scale proportional ABSOLUT in celula
Public Function PlaceThumbnail( _
    ByVal targetPage As Page, _
    ByVal thumbRef As String, _
    ByVal cellLeftMm As Double, _
    ByVal cellBottomMm As Double, _
    ByVal cellWidthMm As Double, _
    ByVal cellHeightMm As Double, _
    ByVal padMm As Double) As Shape
    
    Dim src As Shape
    Dim s As Shape
    Dim destLyr As Layer
    Dim availW As Double
    Dim availH As Double
    Dim imgW As Double
    Dim imgH As Double
    Dim scaleFactor As Double
    Dim finalW As Double
    Dim finalH As Double
    Dim cx As Double
    Dim cy As Double
    Dim srcLyr As Layer
    Dim guard As Long
    
    Set PlaceThumbnail = Nothing
    If Len(thumbRef) = 0 Then Exit Function
    
    Set src = FindThumbShape(thumbRef)
    If src Is Nothing Then Exit Function
    
    availW = cellWidthMm - 2 * padMm
    availH = cellHeightMm - 2 * padMm
    If availW < 2 Then availW = 2
    If availH < 2 Then availH = 2
    
    Set destLyr = GetContentLayer(targetPage)
    If destLyr Is Nothing Then Exit Function
    
    On Error Resume Next
    Set srcLyr = src.Layer
    srcLyr.Visible = True
    srcLyr.Editable = True
    
    Set s = src.Duplicate(0, 0)
    srcLyr.Visible = False
    
    If s Is Nothing Then
        srcLyr.Visible = True
        src.CreateSelection
        ActiveSelection.Copy
        destLyr.Activate
        destLyr.Paste
        Set s = ActiveSelection(1)
        srcLyr.Visible = False
    End If
    On Error GoTo 0
    
    If s Is Nothing Then Exit Function
    
    On Error Resume Next
    If s.Layer.Name = THUMB_LAYER Then s.MoveToLayer destLyr
    If Not s.Layer Is destLyr Then s.MoveToLayer destLyr
    On Error GoTo 0
    
    s.Name = "TBL_REP_THUMB_" & thumbRef
    
    ' Curatam selectia ca sa nu afectam alt obiect
    On Error Resume Next
    ActiveDocument.ClearSelection
    On Error GoTo 0
    
    imgW = s.SizeWidth
    imgH = s.SizeHeight
    If imgW < 0.01 Or imgH < 0.01 Then Exit Function
    
    ' Factor unic => proportii pastrate
    scaleFactor = availW / imgW
    If imgH * scaleFactor > availH Then scaleFactor = availH / imgH
    finalW = imgW * scaleFactor
    finalH = imgH * scaleFactor
    
    ' Redimensionare DIRECT pe obiectul s (fara ActiveSelection)
    On Error Resume Next
    s.SetSize finalW, finalH
    If Err.Number <> 0 Then
        Err.Clear
        s.SizeWidth = finalW
        s.SizeHeight = finalH
    End If
    On Error GoTo 0
    
    ' Daca tot e prea mare, mai incearca direct pe s
    guard = 0
    Do While guard < 10
        imgW = s.SizeWidth
        imgH = s.SizeHeight
        If imgW <= availW + 0.1 And imgH <= availH + 0.1 Then Exit Do
        
        scaleFactor = availW / imgW
        If imgH * scaleFactor > availH Then scaleFactor = availH / imgH
        If scaleFactor >= 0.99 Then Exit Do
        
        On Error Resume Next
        s.SetSize imgW * scaleFactor, imgH * scaleFactor
        If Err.Number <> 0 Then
            Err.Clear
            s.SizeWidth = imgW * scaleFactor
            s.SizeHeight = imgH * scaleFactor
        End If
        On Error GoTo 0
        
        guard = guard + 1
    Loop
    
    ' Centru in celula
    cx = cellLeftMm + cellWidthMm / 2#
    cy = cellBottomMm + cellHeightMm / 2#
    On Error Resume Next
    s.CenterX = cx
    s.CenterY = cy
    On Error GoTo 0
    
    Set PlaceThumbnail = s
End Function

Private Function GetContentLayer(ByVal pg As Page) As Layer
    Dim lyr As Layer
    Dim i As Long
    On Error Resume Next
    For i = 1 To pg.Layers.Count
        Set lyr = pg.Layers(i)
        If lyr.Name = "Layer 1" Or lyr.Name = "Strat 1" Then
            Set GetContentLayer = lyr
            Exit Function
        End If
    Next i
    For Each lyr In pg.Layers
        If lyr.Name <> THUMB_LAYER And lyr.Name <> "TBL_REP_META" _
           And lyr.Name <> "Guides" And lyr.Name <> "Ghidaje" Then
            Set GetContentLayer = lyr
            Exit Function
        End If
    Next lyr
    Set GetContentLayer = pg.ActiveLayer
    On Error GoTo 0
End Function

Private Function GetOrCreateThumbLayer(ByVal pg As Page) As Layer
    Dim lyr As Layer
    On Error Resume Next
    Set lyr = pg.Layers(THUMB_LAYER)
    If lyr Is Nothing Then Set lyr = pg.CreateLayer(THUMB_LAYER)
    lyr.Visible = False
    lyr.Editable = True
    On Error GoTo 0
    Set GetOrCreateThumbLayer = lyr
End Function

Private Function FindThumbShape(ByVal thumbName As String) As Shape
    Dim pg As Page
    Dim lyr As Layer
    Dim sh As Shape
    Set FindThumbShape = Nothing
    If ActiveDocument Is Nothing Then Exit Function
    On Error Resume Next
    For Each pg In ActiveDocument.Pages
        For Each lyr In pg.Layers
            For Each sh In lyr.Shapes
                If sh.Name = thumbName Then
                    Set FindThumbShape = sh
                    Exit Function
                End If
            Next sh
        Next lyr
    Next pg
    On Error GoTo 0
End Function

Public Sub DeleteThumbByName(ByVal thumbName As String)
    Dim sh As Shape
    Set sh = FindThumbShape(thumbName)
    On Error Resume Next
    If Not sh Is Nothing Then sh.Delete
    On Error GoTo 0
End Sub

Public Sub RenameThumb(ByVal oldName As String, ByVal newName As String)
    Dim sh As Shape
    If oldName = newName Then Exit Sub
    DeleteThumbByName newName
    Set sh = FindThumbShape(oldName)
    On Error Resume Next
    If Not sh Is Nothing Then sh.Name = newName
    On Error GoTo 0
End Sub

Public Sub CleanupAllThumbs()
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
                If Left$(sh.Name, Len(THUMB_PREFIX)) = THUMB_PREFIX Then toDel.Add sh
                If sh.Name = "TBL_REP_THUMB" Then toDel.Add sh
            Next sh
        Next lyr
    Next pg
    For i = 1 To toDel.Count
        toDel(i).Delete
    Next i
    On Error GoTo 0
    CleanupThumbFiles False
End Sub

Public Sub CleanupThumbFiles(Optional ByVal onlyOrphans As Boolean = False)
    Dim folder As String
    Dim fso As Object
    Dim f As Object
    folder = Environ$("TEMP") & "\CorelTabelRepere"
    On Error Resume Next
    Set fso = CreateObject("Scripting.FileSystemObject")
    If Not fso.FolderExists(folder) Then Exit Sub
    For Each f In fso.GetFolder(folder).Files
        f.Delete True
    Next f
    On Error GoTo 0
End Sub

Public Function GetThumbFolder() As String
    Dim folder As String
    folder = Environ$("TEMP") & "\CorelTabelRepere"
    EnsureFolder folder
    GetThumbFolder = folder
End Function

Public Sub EnsureFolder(ByVal folder As String)
    Dim fso As Object
    Set fso = CreateObject("Scripting.FileSystemObject")
    If Not fso.FolderExists(folder) Then fso.CreateFolder folder
End Sub
