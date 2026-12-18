Attribute VB_Name = "modLayout"
' Tabel pe ACEEASI pagina cu desenul: blocuri A4 una langa alta
' Thumbnail: Duplicate pe aceeasi pagina (fara copy intre pagini)

Option Explicit

' Dimensiune bloc tabel = A4 (mm)
Private Const BLOCK_W As Double = 210
Private Const BLOCK_H As Double = 297
Private Const MARGIN As Double = 10
Private Const HEADER_H As Double = 34
Private Const COL_HEADER_H As Double = 10
Private Const ROW_H As Double = 30
Private Const FOOTER_H As Double = 10
Private Const GAP As Double = 2
Private Const CELL_PAD As Double = 2
Private Const BLOCK_GAP As Double = 15
Private Const ARTWORK_GAP As Double = 20

Private Const COL_NR As Double = 12
Private Const COL_THUMB As Double = 42
Private Const COL_DEN As Double = 48
Private Const COL_DIM As Double = 32
Private Const COL_MAT As Double = 32
Private Const COL_QTY As Double = 20

Private Const BLOCK_PREFIX As String = "TBL_REP_BLOCK_"
Private Const PAGE_PREFIX As String = "Tabel Repere "
Private Const GROUP_PREFIX As String = "TBL_REP_PAGE_"

' Originea blocului curent (colt stanga-jos)
Private gBlockLeft As Double
Private gBlockBottom As Double

Public Sub RebuildTable()
    Dim doc As Document
    Dim items() As ReperItem
    Dim n As Long, i As Long
    Dim r As ReperItem
    Dim blocksNeeded As Long
    Dim rowsPerBlock As Long
    Dim blockIndex As Long
    Dim rowInBlock As Long
    Dim startIdx As Long
    Dim pg As Page
    Dim contentTop As Double
    Dim yBottom As Double
    Dim oldUnit As Long
    Dim startLeft As Double
    Dim startBottom As Double
    
    If ActiveDocument Is Nothing Then
        MsgBox "Nu exista document activ.", vbExclamation, "Tabel Repere"
        Exit Sub
    End If
    
    EnsureStoreInitialized
    Set doc = ActiveDocument
    
    n = gRepere.Count
    DeleteExistingTablePages doc
    
    If n = 0 Then
        SaveStoreToDocument
        Exit Sub
    End If
    
    ReDim items(1 To n)
    i = 1
    For Each r In gRepere
        Set items(i) = r
        i = i + 1
    Next r
    
    rowsPerBlock = CalcRowsPerBlock()
    If rowsPerBlock < 1 Then rowsPerBlock = 1
    blocksNeeded = (n + rowsPerBlock - 1) \ rowsPerBlock
    
    oldUnit = doc.Unit
    doc.Unit = cdrMillimeter
    
    On Error GoTo RestoreUnit
    
    ' Lucram pe pagina activa (desenul)
    Set pg = ActivePage
    If pg Is Nothing Then Set pg = doc.Pages(1)
    pg.Activate
    
    FindTableAnchor pg, startLeft, startBottom
    EnsurePageFitsBlocks pg, startLeft, startBottom, blocksNeeded
    
    For blockIndex = 1 To blocksNeeded
        startIdx = (blockIndex - 1) * rowsPerBlock + 1
        
        gBlockLeft = startLeft + (blockIndex - 1) * (BLOCK_W + BLOCK_GAP)
        gBlockBottom = startBottom
        
        ' Cadru A4 al blocului
        DrawBlockFrame pg, blockIndex
        
        DrawPageHeader pg
        DrawColumnHeaders pg, BlockContentTop()
        
        contentTop = BlockContentTop() - COL_HEADER_H
        
        For rowInBlock = 0 To rowsPerBlock - 1
            i = startIdx + rowInBlock
            If i > n Then Exit For
            yBottom = contentTop - (rowInBlock + 1) * (ROW_H + 1)
            DrawDataRow pg, items(i), yBottom
        Next rowInBlock
        
        DrawFooter pg, blockIndex, blocksNeeded
    Next blockIndex
    
    SaveStoreToDocument
    doc.Unit = oldUnit
    Exit Sub
    
RestoreUnit:
    Dim errNum As Long
    Dim errDesc As String
    errNum = Err.Number
    errDesc = Err.Description
    On Error Resume Next
    doc.Unit = oldUnit
    On Error GoTo 0
    If errNum <> 0 Then
        MsgBox "Eroare la generarea tabelului: " & errDesc, vbCritical, "Tabel Repere"
    End If
End Sub

Private Function CalcRowsPerBlock() As Long
    Dim usable As Double
    usable = BLOCK_H - 2 * MARGIN - HEADER_H - GAP - COL_HEADER_H - GAP - FOOTER_H - GAP
    CalcRowsPerBlock = Int(usable / (ROW_H + 1))
End Function

Private Function BlockContentTop() As Double
    BlockContentTop = gBlockBottom + BLOCK_H - MARGIN - HEADER_H - GAP
End Function

' Gaseste loc langa desen (in dreapta bounding-box-ului artwork)
Private Sub FindTableAnchor(ByVal pg As Page, ByRef outLeft As Double, ByRef outBottom As Double)
    Dim leftB As Double, botB As Double, rightB As Double, topB As Double
    Dim hasArt As Boolean
    
    hasArt = GetArtworkBounds(pg, leftB, botB, rightB, topB)
    
    If hasArt Then
        outLeft = rightB + ARTWORK_GAP
        ' Aliniem baza blocului cu baza artwork-ului, dar nu sub 0
        outBottom = botB
        If outBottom < 0 Then outBottom = MARGIN
        ' Daca artwork e mai inalt decat A4, coboram putin ca blocul sa stea pe pagina
        If outBottom + BLOCK_H > pg.SizeHeight Then
            outBottom = pg.SizeHeight - BLOCK_H - MARGIN
            If outBottom < MARGIN Then outBottom = MARGIN
        End If
    Else
        outLeft = MARGIN
        outBottom = MARGIN
    End If
End Sub

Private Function GetArtworkBounds(ByVal pg As Page, _
    ByRef leftB As Double, ByRef botB As Double, _
    ByRef rightB As Double, ByRef topB As Double) As Boolean
    
    Dim lyr As Layer
    Dim sh As Shape
    Dim first As Boolean
    
    GetArtworkBounds = False
    first = True
    
    On Error Resume Next
    For Each lyr In pg.Layers
        If lyr.Name = "TBL_REP_THUMBS" Then GoTo NextLyr
        If lyr.Name = "TBL_REP_META" Then GoTo NextLyr
        For Each sh In lyr.Shapes
            If IsTableRelatedShape(sh) Then GoTo NextSh
            If first Then
                leftB = sh.LeftX
                botB = sh.BottomY
                rightB = sh.LeftX + sh.SizeWidth
                topB = sh.BottomY + sh.SizeHeight
                first = False
            Else
                If sh.LeftX < leftB Then leftB = sh.LeftX
                If sh.BottomY < botB Then botB = sh.BottomY
                If sh.LeftX + sh.SizeWidth > rightB Then rightB = sh.LeftX + sh.SizeWidth
                If sh.BottomY + sh.SizeHeight > topB Then topB = sh.BottomY + sh.SizeHeight
            End If
NextSh:
        Next sh
NextLyr:
    Next lyr
    On Error GoTo 0
    
    GetArtworkBounds = Not first
End Function

Private Function IsTableRelatedShape(ByVal sh As Shape) As Boolean
    Dim n As String
    n = sh.Name
    If Left$(n, Len(BLOCK_PREFIX)) = BLOCK_PREFIX Then IsTableRelatedShape = True: Exit Function
    If Left$(n, Len(GROUP_PREFIX)) = GROUP_PREFIX Then IsTableRelatedShape = True: Exit Function
    If Left$(n, 8) = "TBL_REP_" Then IsTableRelatedShape = True: Exit Function
    If Left$(n, 10) = "TBL_THUMB_" Then IsTableRelatedShape = True: Exit Function
    IsTableRelatedShape = False
End Function

Private Sub EnsurePageFitsBlocks(ByVal pg As Page, ByVal startLeft As Double, _
                                 ByVal startBottom As Double, ByVal blocksNeeded As Long)
    Dim needW As Double
    Dim needH As Double
    
    needW = startLeft + blocksNeeded * BLOCK_W + (blocksNeeded - 1) * BLOCK_GAP + MARGIN
    needH = startBottom + BLOCK_H + MARGIN
    
    On Error Resume Next
    If pg.SizeWidth < needW Then pg.SizeWidth = needW
    If pg.SizeHeight < needH Then pg.SizeHeight = needH
    On Error GoTo 0
End Sub

Private Sub DrawBlockFrame(ByVal pg As Page, ByVal blockIndex As Long)
    Dim lyr As Layer
    Dim sh As Shape
    Set lyr = GetContentLayer(pg)
    Set sh = CreateRect(lyr, gBlockLeft, gBlockBottom, BLOCK_W, BLOCK_H, False)
    On Error Resume Next
    sh.Outline.Width = 0.5
    sh.Name = BLOCK_PREFIX & CStr(blockIndex)
    On Error GoTo 0
End Sub

Private Sub DrawPageHeader(ByVal pg As Page)
    Dim lyr As Layer
    Dim yBottom As Double
    Dim boxW As Double
    Dim x As Double
    Dim labelH As Double
    Dim fieldH As Double
    
    Set lyr = GetContentLayer(pg)
    labelH = 5
    fieldH = HEADER_H - labelH - 6
    
    CreateLabel lyr, gBlockLeft + MARGIN, gBlockBottom + BLOCK_H - MARGIN - 5, _
                BLOCK_W - 2 * MARGIN, 5, "TABEL REPERE", True, cdrCenterAlignment
    
    yBottom = gBlockBottom + BLOCK_H - MARGIN - 5 - HEADER_H + 2
    boxW = (BLOCK_W - 2 * MARGIN - 2 * GAP) / 3
    x = gBlockLeft + MARGIN
    
    CreateLabel lyr, x, yBottom + fieldH, boxW, labelH, "Nr. comanda", False, cdrCenterAlignment
    CreateFieldBox lyr, x, yBottom, boxW, fieldH, CleanHeaderText(gNrComanda)
    
    x = x + boxW + GAP
    CreateLabel lyr, x, yBottom + fieldH, boxW, labelH, "Client", False, cdrCenterAlignment
    CreateFieldBox lyr, x, yBottom, boxW, fieldH, CleanHeaderText(gClient)
    
    x = x + boxW + GAP
    CreateLabel lyr, x, yBottom + fieldH, boxW, labelH, "Denumire comanda", False, cdrCenterAlignment
    CreateFieldBox lyr, x, yBottom, boxW, fieldH, CleanHeaderText(gDenumireComanda)
End Sub

Private Function CleanHeaderText(ByVal s As String) As String
    Dim p As Long
    s = Replace(s, vbCr, "")
    s = Replace(s, vbLf, "")
    p = InStr(1, s, "REPER|", vbTextCompare)
    If p > 0 Then s = Left$(s, p - 1)
    p = InStr(1, s, "C:\", vbTextCompare)
    If p > 1 Then s = Left$(s, p - 1)
    CleanHeaderText = Trim$(s)
End Function

Private Sub DrawColumnHeaders(ByVal pg As Page, ByVal topMm As Double)
    Dim yBottom As Double
    Dim x As Double
    Dim lyr As Layer
    
    Set lyr = GetContentLayer(pg)
    yBottom = topMm - COL_HEADER_H
    x = gBlockLeft + MARGIN
    
    CreateHeaderCell lyr, x, yBottom, COL_NR, COL_HEADER_H, "Nr"
    x = x + COL_NR
    CreateHeaderCell lyr, x, yBottom, COL_THUMB, COL_HEADER_H, "Previzualizare"
    x = x + COL_THUMB
    CreateHeaderCell lyr, x, yBottom, COL_DEN, COL_HEADER_H, "Denumire reper"
    x = x + COL_DEN
    CreateHeaderCell lyr, x, yBottom, COL_DIM, COL_HEADER_H, "Dimensiune"
    x = x + COL_DIM
    CreateHeaderCell lyr, x, yBottom, COL_MAT, COL_HEADER_H, "Material"
    x = x + COL_MAT
    CreateHeaderCell lyr, x, yBottom, COL_QTY, COL_HEADER_H, "Cantitate"
End Sub

Private Sub DrawDataRow(ByVal pg As Page, ByVal item As ReperItem, ByVal yBottomMm As Double)
    Dim x As Double
    Dim lyr As Layer
    Dim cell As Shape
    
    Set lyr = GetContentLayer(pg)
    x = gBlockLeft + MARGIN
    
    CreateDataCell lyr, x, yBottomMm, COL_NR, ROW_H, CStr(item.Numar), True
    x = x + COL_NR
    
    Set cell = CreateRect(lyr, x, yBottomMm, COL_THUMB, ROW_H, False)
    On Error Resume Next
    cell.Fill.ApplyUniformFill CreateRGBColor(255, 255, 255)
    On Error GoTo 0
    
    ' Duplicate pe aceeasi pagina + scale in celula
    PlaceThumbnail pg, item.ThumbPath, x, yBottomMm, COL_THUMB, ROW_H, CELL_PAD
    x = x + COL_THUMB
    
    CreateDataCell lyr, x, yBottomMm, COL_DEN, ROW_H, item.Denumire, True
    x = x + COL_DEN
    CreateDataCell lyr, x, yBottomMm, COL_DIM, ROW_H, item.DimensiuneText(), True
    x = x + COL_DIM
    CreateDataCell lyr, x, yBottomMm, COL_MAT, ROW_H, item.Material, True
    x = x + COL_MAT
    CreateDataCell lyr, x, yBottomMm, COL_QTY, ROW_H, item.Cantitate, True
End Sub

Private Sub DrawFooter(ByVal pg As Page, ByVal pageNo As Long, ByVal pageCount As Long)
    Dim lyr As Layer
    Set lyr = GetContentLayer(pg)
    CreateLabel lyr, gBlockLeft + MARGIN, gBlockBottom + MARGIN, BLOCK_W - 2 * MARGIN, FOOTER_H, _
                "Pagina " & CStr(pageNo) & " / " & CStr(pageCount), False, cdrCenterAlignment
End Sub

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
        If lyr.Name <> "TBL_REP_THUMBS" And lyr.Name <> "TBL_REP_META" _
           And lyr.Name <> "Guides" And lyr.Name <> "Ghidaje" Then
            Set GetContentLayer = lyr
            Exit Function
        End If
    Next lyr
    
    Set GetContentLayer = pg.ActiveLayer
    On Error GoTo 0
End Function

Private Function CreateRect(ByVal lyr As Layer, ByVal leftMm As Double, ByVal bottomMm As Double, _
                            ByVal wMm As Double, ByVal hMm As Double, ByVal filled As Boolean) As Shape
    Dim sh As Shape
    Set sh = lyr.CreateRectangle(leftMm, bottomMm + hMm, leftMm + wMm, bottomMm)
    On Error Resume Next
    sh.Outline.Width = 0.1
    sh.Outline.Color.RGBAssign 0, 0, 0
    If filled Then
        sh.Fill.ApplyUniformFill CreateRGBColor(230, 230, 230)
    Else
        sh.Fill.ApplyNoFill
    End If
    On Error GoTo 0
    Set CreateRect = sh
End Function

Private Function CreateHeaderCell(ByVal lyr As Layer, ByVal leftMm As Double, ByVal bottomMm As Double, _
                                  ByVal wMm As Double, ByVal hMm As Double, ByVal text As String) As Shape
    CreateRect lyr, leftMm, bottomMm, wMm, hMm, True
    Set CreateHeaderCell = CreateParagraphInBox(lyr, leftMm, bottomMm, wMm, hMm, text, True)
End Function

Private Function CreateDataCell(ByVal lyr As Layer, ByVal leftMm As Double, ByVal bottomMm As Double, _
                                ByVal wMm As Double, ByVal hMm As Double, ByVal text As String, _
                                ByVal center As Boolean) As Shape
    CreateRect lyr, leftMm, bottomMm, wMm, hMm, False
    Set CreateDataCell = CreateParagraphInBox(lyr, leftMm, bottomMm, wMm, hMm, text, False)
End Function

Private Function CreateFieldBox(ByVal lyr As Layer, ByVal leftMm As Double, ByVal bottomMm As Double, _
                                ByVal wMm As Double, ByVal hMm As Double, ByVal text As String) As Shape
    CreateRect lyr, leftMm, bottomMm, wMm, hMm, False
    Set CreateFieldBox = CreateParagraphInBox(lyr, leftMm, bottomMm, wMm, hMm, text, False)
End Function

Private Function CreateLabel(ByVal lyr As Layer, ByVal leftMm As Double, ByVal bottomMm As Double, _
                             ByVal wMm As Double, ByVal hMm As Double, ByVal text As String, _
                             ByVal bold As Boolean, ByVal align As Long) As Shape
    Set CreateLabel = CreateParagraphInBox(lyr, leftMm, bottomMm, wMm, hMm, text, bold)
End Function

Private Function CreateParagraphInBox(ByVal lyr As Layer, ByVal leftMm As Double, ByVal bottomMm As Double, _
                                      ByVal wMm As Double, ByVal hMm As Double, ByVal text As String, _
                                      ByVal bold As Boolean) As Shape
    Dim sh As Shape
    Dim pad As Double
    Dim boldFlag As Long
    Dim fr As Object
    pad = 0.8
    
    If bold Then boldFlag = cdrTrue Else boldFlag = cdrFalse
    text = Replace(Replace(text, vbCr, ""), vbLf, "")
    
    On Error Resume Next
    Set sh = lyr.CreateParagraphText( _
        leftMm + pad, bottomMm + hMm - pad, leftMm + wMm - pad, bottomMm + pad, _
        text, , , "Arial", 8, boldFlag, , , cdrCenterAlignment)
    
    If Not sh Is Nothing Then
        sh.Text.Story.Alignment = cdrCenterAlignment
        For Each fr In sh.Text.Frames
            fr.VerticalAlignment = 1
        Next fr
        sh.Name = "TBL_REP_TXT"
    End If
    On Error GoTo 0
    
    Set CreateParagraphInBox = sh
End Function

' Sterge blocuri tabel + pagini vechi "Tabel Repere *"
Public Sub DeleteExistingTablePages(ByVal doc As Document)
    Dim pg As Page
    Dim toDelete As Collection
    Dim i As Long
    
    Set toDelete = New Collection
    
    For Each pg In doc.Pages
        DeleteTableShapesOnPage pg
        If Left$(pg.Name, Len(PAGE_PREFIX)) = PAGE_PREFIX Then
            toDelete.Add pg.Index
        End If
    Next pg
    
    For i = toDelete.Count To 1 Step -1
        On Error Resume Next
        If doc.Pages.Count > 1 Then doc.Pages(toDelete(i)).Delete
        On Error GoTo 0
    Next i
End Sub

Private Sub DeleteTableShapesOnPage(ByVal pg As Page)
    Dim lyr As Layer
    Dim sh As Shape
    Dim toDel As Collection
    Dim i As Long
    
    Set toDel = New Collection
    On Error Resume Next
    For Each lyr In pg.Layers
        If lyr.Name = "TBL_REP_THUMBS" Then GoTo NextLyr
        For Each sh In lyr.Shapes
            If IsTableRelatedShape(sh) And Left$(sh.Name, 10) <> "TBL_THUMB_" Then
                toDel.Add sh
            End If
        Next sh
NextLyr:
    Next lyr
    For i = 1 To toDel.Count
        toDel(i).Delete
    Next i
    On Error GoTo 0
End Sub

Public Sub UpdateHeadersOnTablePages()
    If gRepere Is Nothing Then Exit Sub
    If gRepere.Count = 0 Then Exit Sub
    RebuildTable
End Sub
