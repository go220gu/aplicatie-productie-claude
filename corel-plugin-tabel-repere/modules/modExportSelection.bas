Attribute VB_Name = "modExportSelection"
' Export selectie ca PNG - pastreaza proportiile (Width/Height = 0)

Option Explicit

Public Function ExportSelectionToPng(ByVal outPath As String, ByVal dpi As Long) As Boolean
    ExportSelectionToPng = False
    
    On Error Resume Next
    Kill outPath
    On Error GoTo 0
    
    If TryExportBitmap(outPath, dpi) Then
        ExportSelectionToPng = True
        Exit Function
    End If
    
    If TryCopyPasteBitmapExport(outPath, dpi) Then
        ExportSelectionToPng = True
    End If
End Function

Private Function TryExportBitmap(ByVal outPath As String, ByVal dpi As Long) As Boolean
    Dim expFilter As ExportFilter
    Dim sr As ShapeRange
    
    TryExportBitmap = False
    On Error GoTo Fail
    
    Set sr = ActiveSelectionRange
    If sr Is Nothing Or sr.Count = 0 Then Exit Function
    
    ' IMPORTANT: Width=0, Height=0 => Corel pastreaza aspectul real al selectiei
    ' (daca fortam pxW/pxH, PNG-ul se deformeaza)
    Set expFilter = ActiveDocument.ExportBitmap( _
        outPath, _
        cdrPNG, _
        cdrSelection, _
        cdrRGBColorImage, _
        0, 0, _
        dpi, dpi, _
        cdrNormalAntiAliasing, _
        False, False, True)
    
    If Not expFilter Is Nothing Then
        expFilter.Finish
        TryExportBitmap = (Dir(outPath) <> "")
    End If
    Exit Function
Fail:
    TryExportBitmap = False
End Function

Private Function TryCopyPasteBitmapExport(ByVal outPath As String, ByVal dpi As Long) As Boolean
    Dim tmpDoc As Document
    Dim expFilter As ExportFilter
    Dim sh As Shape
    Dim w As Double
    Dim h As Double
    Dim maxSide As Double
    
    TryCopyPasteBitmapExport = False
    On Error GoTo Fail
    
    ActiveSelection.Copy
    
    Set tmpDoc = CreateDocument
    tmpDoc.Unit = cdrMillimeter
    tmpDoc.ActiveLayer.Paste
    
    Set sh = tmpDoc.ActiveLayer.Shapes(1)
    If sh Is Nothing Then GoTo Fail
    
    w = sh.SizeWidth
    h = sh.SizeHeight
    If w < 1 Then w = 1
    If h < 1 Then h = 1
    maxSide = w
    If h > maxSide Then maxSide = h
    
    ' Pagina putin mai mare decat obiectul, fara a-l forta la un aspect fix
    On Error Resume Next
    tmpDoc.ActivePage.SizeWidth = maxSide + 20
    tmpDoc.ActivePage.SizeHeight = maxSide + 20
    sh.CenterX = tmpDoc.ActivePage.SizeWidth / 2
    sh.CenterY = tmpDoc.ActivePage.SizeHeight / 2
    On Error GoTo Fail
    
    Set expFilter = tmpDoc.ExportBitmap( _
        outPath, _
        cdrPNG, _
        cdrCurrentPage, _
        cdrRGBColorImage, _
        0, 0, _
        dpi, dpi, _
        cdrNormalAntiAliasing, _
        False, False, True)
    If Not expFilter Is Nothing Then expFilter.Finish
    
    On Error Resume Next
    tmpDoc.Close
    On Error GoTo 0
    
    TryCopyPasteBitmapExport = (Dir(outPath) <> "")
    Exit Function
    
Fail:
    On Error Resume Next
    If Not tmpDoc Is Nothing Then tmpDoc.Close
    TryCopyPasteBitmapExport = False
End Function
