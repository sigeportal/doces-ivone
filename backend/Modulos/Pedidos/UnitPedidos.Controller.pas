unit UnitPedidos.Controller;

interface

uses
  Horse,
  Horse.Commons,
  Horse.GBSwagger,
  Classes,
  SysUtils,
  System.Json,
  System.Math,
  UnitPedEst.Model,
  System.Generics.Collections,
  System.Variants,
  UnitPedEstAdicionais.Model;

type
  TPedidosController = class
  private
    class function BuscaItens(CodPedido: integer): TList<TPedEst>;
    class function BuscaPagamentosJson(CodPedido: integer): TJSONArray;
    class procedure CarregarPagamentosEmLote(const PedidoIds: TList<Integer>; const PagMap: TDictionary<Integer, TJSONArray>);
    class procedure CarregarAdicionaisEmLote(const ItemIds: TList<Integer>; const ItemMap: TDictionary<Integer, TJSONObject>);
    class function ParseJsonObjectSafe(const Body: string): TJSONObject;
    class function GetJsonStr(Obj: TJSONObject; const Key1, Key2: string; const DefaultVal: string = ''): string;
    class function GetJsonFloat(Obj: TJSONObject; const Key1, Key2: string; const DefaultVal: Double = 0): Double;
    class function GetJsonInt(Obj: TJSONObject; const Key1, Key2: string; const DefaultVal: Integer = 0): Integer;
    class function GetJsonArrayCI(Obj: TJSONObject; const Key1, Key2: string): TJSONArray;
  public
    class procedure Router;
    class procedure Get(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure GetForID(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure Post(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure Put(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure Cancelar(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure NotificarMotoboy(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure Delete(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure GetForIDCliente(Req: THorseRequest; Res: THorseResponse; Next: TProc);
  end;

implementation

{ TPedidosController }

uses
  UnitConnection.Model.Interfaces,
  UnitDatabase,
  UnitFunctions,
  UnitPedidos.Model,
  UnitTabela.Helpers,
  UnitConstants,
  UnitValidaTokenJWT.Middleware,
  UnitPdvSchema.Service,
  System.Net.HttpClient,
  System.Net.URLClient;

class function TPedidosController.ParseJsonObjectSafe(const Body: string): TJSONObject;
var
  Val: TJSONValue;
begin
  Result := nil;
  if Body.Trim.IsEmpty then
    Exit;
  Val := TJSONObject.ParseJSONValue(Body);
  if Val is TJSONObject then
    Result := TJSONObject(Val)
  else
    Val.Free;
end;

class function TPedidosController.GetJsonStr(Obj: TJSONObject; const Key1, Key2: string; const DefaultVal: string): string;
var
  Val: TJSONValue;
begin
  Result := DefaultVal;
  if Obj = nil then Exit;
  Val := Obj.GetValue(Key1);
  if (Val = nil) and (not Key2.IsEmpty) then
    Val := Obj.GetValue(Key2);
  if (Val <> nil) and (not (Val is TJSONNull)) then
    Result := Val.Value;
end;

class function TPedidosController.GetJsonFloat(Obj: TJSONObject; const Key1, Key2: string; const DefaultVal: Double): Double;
var
  Val: TJSONValue;
begin
  Result := DefaultVal;
  if Obj = nil then Exit;
  Val := Obj.GetValue(Key1);
  if (Val = nil) and (not Key2.IsEmpty) then
    Val := Obj.GetValue(Key2);
  if Val is TJSONNumber then
    Result := TJSONNumber(Val).AsDouble
  else if (Val <> nil) and (not (Val is TJSONNull)) then
    Result := StrToFloatDef(Val.Value.Replace(',', '.'), DefaultVal, TFormatSettings.Invariant);
end;

class function TPedidosController.GetJsonInt(Obj: TJSONObject; const Key1, Key2: string; const DefaultVal: Integer): Integer;
var
  Val: TJSONValue;
begin
  Result := DefaultVal;
  if Obj = nil then Exit;
  Val := Obj.GetValue(Key1);
  if (Val = nil) and (not Key2.IsEmpty) then
    Val := Obj.GetValue(Key2);
  if Val is TJSONNumber then
    Result := TJSONNumber(Val).AsInt
  else if (Val <> nil) and (not (Val is TJSONNull)) then
    Result := StrToIntDef(Val.Value, DefaultVal);
end;

class function TPedidosController.GetJsonArrayCI(Obj: TJSONObject; const Key1, Key2: string): TJSONArray;
var
  Val: TJSONValue;
begin
  Result := nil;
  if Obj = nil then Exit;
  Val := Obj.GetValue(Key1);
  if (Val = nil) and (not Key2.IsEmpty) then
    Val := Obj.GetValue(Key2);
  if Val is TJSONArray then
    Result := TJSONArray(Val);
end;

class function TPedidosController.BuscaPagamentosJson(CodPedido: integer): TJSONArray;
var
  QueryPag: iQuery;
  PagObj: TJSONObject;
begin
  Result := TJSONArray.Create;
  QueryPag := TDatabase.Query;
  QueryPag.Clear;
  QueryPag.Add('SELECT PP_CODIGO, PP_PED, PP_TIPO_PGM, PP_VALOR, PP_TROCO');
  QueryPag.Add('FROM PED_PAGAMENTOS WHERE PP_PED = :PED ORDER BY PP_CODIGO');
  QueryPag.AddParam('PED', CodPedido);
  QueryPag.Open();
  QueryPag.DataSet.First;
  while not QueryPag.DataSet.Eof do
  begin
    PagObj := TJSONObject.Create;
    PagObj.AddPair('codigo', TJSONNumber.Create(QueryPag.DataSet.FieldByName('PP_CODIGO').AsInteger));
    PagObj.AddPair('ped', TJSONNumber.Create(QueryPag.DataSet.FieldByName('PP_PED').AsInteger));
    PagObj.AddPair('tipo_pgm', TJSONNumber.Create(QueryPag.DataSet.FieldByName('PP_TIPO_PGM').AsInteger));
    PagObj.AddPair('valor', TJSONNumber.Create(QueryPag.DataSet.FieldByName('PP_VALOR').AsFloat));
    PagObj.AddPair('troco', TJSONNumber.Create(QueryPag.DataSet.FieldByName('PP_TROCO').AsFloat));
    Result.AddElement(PagObj);
    QueryPag.DataSet.Next;
  end;
end;

class procedure TPedidosController.CarregarPagamentosEmLote(const PedidoIds: TList<Integer>; const PagMap: TDictionary<Integer, TJSONArray>);
const
  CHUNK_SIZE = 500;
var
  StartIdx, EndIdx, I, PedId: Integer;
  IdsBuilder: TStringBuilder;
  QueryPag: iQuery;
  PagArr: TJSONArray;
  PagObj: TJSONObject;
begin
  if (PedidoIds = nil) or (PedidoIds.Count = 0) or (PagMap = nil) then
    Exit;

  QueryPag := TDatabase.Query;
  StartIdx := 0;
  while StartIdx < PedidoIds.Count do
  begin
    EndIdx := Min(StartIdx + CHUNK_SIZE - 1, PedidoIds.Count - 1);
    IdsBuilder := TStringBuilder.Create;
    try
      for I := StartIdx to EndIdx do
      begin
        if I > StartIdx then
          IdsBuilder.Append(',');
        IdsBuilder.Append(PedidoIds[I]);
      end;

      QueryPag.Clear;
      QueryPag.Add(
        'SELECT PP_CODIGO, PP_PED, PP_TIPO_PGM, PP_VALOR, PP_TROCO ' +
        'FROM PED_PAGAMENTOS ' +
        'WHERE PP_PED IN (' + IdsBuilder.ToString + ') ' +
        'ORDER BY PP_PED, PP_CODIGO'
      );
      QueryPag.Open();
      QueryPag.DataSet.First;
      while not QueryPag.DataSet.Eof do
      begin
        PedId := QueryPag.DataSet.FieldByName('PP_PED').AsInteger;
        if PagMap.TryGetValue(PedId, PagArr) then
        begin
          PagObj := TJSONObject.Create;
          PagObj.AddPair('codigo', TJSONNumber.Create(QueryPag.DataSet.FieldByName('PP_CODIGO').AsInteger));
          PagObj.AddPair('ped', TJSONNumber.Create(PedId));
          PagObj.AddPair('tipo_pgm', TJSONNumber.Create(QueryPag.DataSet.FieldByName('PP_TIPO_PGM').AsInteger));
          PagObj.AddPair('valor', TJSONNumber.Create(QueryPag.DataSet.FieldByName('PP_VALOR').AsFloat));
          PagObj.AddPair('troco', TJSONNumber.Create(QueryPag.DataSet.FieldByName('PP_TROCO').AsFloat));
          PagArr.AddElement(PagObj);
        end;
        QueryPag.DataSet.Next;
      end;
    finally
      IdsBuilder.Free;
    end;
    StartIdx := EndIdx + 1;
  end;
end;

class procedure TPedidosController.CarregarAdicionaisEmLote(const ItemIds: TList<Integer>; const ItemMap: TDictionary<Integer, TJSONObject>);
const
  CHUNK_SIZE = 500;
var
  StartIdx, EndIdx, I, PeId, CodAdi: Integer;
  IdsBuilder: TStringBuilder;
  QueryAdi: iQuery;
  ItemObj, AdiObj, AdicionalNestedObj: TJSONObject;
  AdicionaisVal: TJSONValue;
  AdicionaisArray: TJSONArray;
  AdiNomeStr: string;
begin
  if (ItemIds = nil) or (ItemIds.Count = 0) or (ItemMap = nil) then
    Exit;

  QueryAdi := TDatabase.Query;
  StartIdx := 0;
  while StartIdx < ItemIds.Count do
  begin
    EndIdx := Min(StartIdx + CHUNK_SIZE - 1, ItemIds.Count - 1);
    IdsBuilder := TStringBuilder.Create;
    try
      for I := StartIdx to EndIdx do
      begin
        if I > StartIdx then
          IdsBuilder.Append(',');
        IdsBuilder.Append(ItemIds[I]);
      end;

      QueryAdi.Clear;
      QueryAdi.Add(
        'SELECT PEA.PEA_CODIGO, PEA.PEA_PE, PEA.PEA_ADI, PEA.PEA_NOME, ' +
        '       PEA.PEA_QUANTIDADE, PEA.PEA_VALOR, ' +
        '       A.ADI_NOME, A.ADI_VALOR ' +
        'FROM PED_EST_ADICIONAIS PEA ' +
        'LEFT JOIN ADICIONAIS A ON A.ADI_CODIGO = PEA.PEA_ADI ' +
        'WHERE PEA.PEA_PE IN (' + IdsBuilder.ToString + ') ' +
        'ORDER BY PEA.PEA_PE, PEA.PEA_CODIGO'
      );
      QueryAdi.Open();
      QueryAdi.DataSet.First;
      while not QueryAdi.DataSet.Eof do
      begin
        PeId := QueryAdi.DataSet.FieldByName('PEA_PE').AsInteger;
        if ItemMap.TryGetValue(PeId, ItemObj) then
        begin
          AdicionaisVal := ItemObj.GetValue('adicionais');
          if AdicionaisVal is TJSONArray then
            AdicionaisArray := TJSONArray(AdicionaisVal)
          else
          begin
            AdicionaisArray := TJSONArray.Create;
            ItemObj.AddPair('adicionais', AdicionaisArray);
          end;

          CodAdi := QueryAdi.DataSet.FieldByName('PEA_ADI').AsInteger;
          AdiNomeStr := QueryAdi.DataSet.FieldByName('PEA_NOME').AsString.Trim;
          if AdiNomeStr.IsEmpty and (not QueryAdi.DataSet.FieldByName('ADI_NOME').IsNull) then
            AdiNomeStr := QueryAdi.DataSet.FieldByName('ADI_NOME').AsString.Trim;

          AdiObj := TJSONObject.Create;
          AdiObj.AddPair('codigo', TJSONNumber.Create(QueryAdi.DataSet.FieldByName('PEA_CODIGO').AsInteger));
          AdiObj.AddPair('codPedEst', TJSONNumber.Create(PeId));
          AdiObj.AddPair('codAdi', TJSONNumber.Create(CodAdi));
          AdiObj.AddPair('nome', AdiNomeStr);
          AdiObj.AddPair('quantidade', TJSONNumber.Create(QueryAdi.DataSet.FieldByName('PEA_QUANTIDADE').AsFloat));
          AdiObj.AddPair('valor', TJSONNumber.Create(QueryAdi.DataSet.FieldByName('PEA_VALOR').AsFloat));

          if not QueryAdi.DataSet.FieldByName('ADI_NOME').IsNull then
          begin
            AdicionalNestedObj := TJSONObject.Create;
            AdicionalNestedObj.AddPair('codigo', TJSONNumber.Create(CodAdi));
            AdicionalNestedObj.AddPair('nome', QueryAdi.DataSet.FieldByName('ADI_NOME').AsString.Trim);
            AdicionalNestedObj.AddPair('valor', TJSONNumber.Create(QueryAdi.DataSet.FieldByName('ADI_VALOR').AsFloat));
            AdiObj.AddPair('adicional', AdicionalNestedObj);
          end;

          AdicionaisArray.AddElement(AdiObj);
        end;
        QueryAdi.DataSet.Next;
      end;
    finally
      IdsBuilder.Free;
    end;
    StartIdx := EndIdx + 1;
  end;
end;

class procedure TPedidosController.Delete(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  id: Integer;
  TxQuery: iQuery;
begin
  TPdvSchemaService.GarantirEstrutura;
  id := Req.Params.Items['id'].ToInteger();

  TxQuery := TDatabase.Query;
  TPdvSchemaService.BeginTx(TxQuery);
  try
    TxQuery.Clear;
    TxQuery.Add('DELETE FROM PED_EST_ADICIONAIS WHERE PEA_PE IN (SELECT PE_CODIGO FROM PED_EST WHERE PE_PED = :ID)');
    TxQuery.AddParam('ID', id);
    TxQuery.ExecSQL;

    TxQuery.Clear;
    TxQuery.Add('DELETE FROM PED_EST WHERE PE_PED = :ID');
    TxQuery.AddParam('ID', id);
    TxQuery.ExecSQL;

    TxQuery.Clear;
    TxQuery.Add('DELETE FROM PED_PAGAMENTOS WHERE PP_PED = :ID');
    TxQuery.AddParam('ID', id);
    TxQuery.ExecSQL;

    TxQuery.Clear;
    TxQuery.Add('DELETE FROM PEDIDOS WHERE PED_CODIGO = :ID');
    TxQuery.AddParam('ID', id);
    TxQuery.ExecSQL;

    TPdvSchemaService.CommitTx(TxQuery);
    Res.Send('').Status(THTTPStatus.NoContent);
  except
    TPdvSchemaService.RollbackTx(TxQuery);
    raise;
  end;
end;

class procedure TPedidosController.Get(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  Query: iQuery;
  Filtros: TStringList;
  SQL: TStringBuilder;
  Limite: Integer;
  Pagina: Integer;
  Pular: Integer;
  ParamName, ParamValue, QueryParams, WhereClause: string;
  aJson, ItensArray, PagArray: TJSONArray;
  PedidoJson, ItemObj: TJSONObject;
  LastPedidoID, CurrentPedidoID, PeCodigo: Integer;
  DataIni, DataFim: TDateTime;
  HasDataIni, HasDataFim: Boolean;
  IncluirAbertos, IncluirEmAberto, ApenasDelivery: Boolean;
  OrigemFiltro, OrigemVal, PagoVal: string;
  VlrPagoVal: Double;
  ValoresFiltro: TStringList;
  Idx: Integer;
  PedidoIds, ItemIds: TList<Integer>;
  PagMap: TDictionary<Integer, TJSONArray>;
  ItemMap: TDictionary<Integer, TJSONObject>;
begin
  TPdvSchemaService.GarantirEstrutura;
  Query := TDatabase.Query;
  Filtros := TStringList.Create;
  ValoresFiltro := TStringList.Create;
  SQL := TStringBuilder.Create;
  aJson := TJSONArray.Create;
  PedidoIds := TList<Integer>.Create;
  ItemIds := TList<Integer>.Create;
  PagMap := TDictionary<Integer, TJSONArray>.Create;
  ItemMap := TDictionary<Integer, TJSONObject>.Create;
  PedidoJson := nil;
  ItensArray := nil;
  HasDataIni := False;
  HasDataFim := False;
  DataIni := 0;
  DataFim := 0;
  IncluirAbertos := False;
  IncluirEmAberto := False;
  ApenasDelivery := False;
  OrigemFiltro := '';
  try
    Limite := 10;
    Pagina := 1;

    if Req.Query.ContainsKey('limit') then
      Limite := StrToIntDef(Req.Query.Items['limit'], 10)
    else if Req.Query.ContainsKey('data_inicio') or Req.Query.ContainsKey('data_fim') or
            Req.Query.ContainsKey('origem') or Req.Query.ContainsKey('apenas_delivery') or
            Req.Query.ContainsKey('incluir_em_aberto') then
      Limite := 0;

    if Req.Query.ContainsKey('page') then
      Pagina := StrToIntDef(Req.Query.Items['page'], 1);

    if Pagina < 1 then
      Pagina := 1;
    if Limite < 0 then
      Limite := 0;
    Pular := (Pagina - 1) * Limite;

    for QueryParams in Req.Query.Dictionary.Keys do
    begin
      ParamName := Trim(QueryParams).ToUpper;
      ParamValue := Trim(Req.Query.Items[QueryParams]);

      if (ParamName = 'LIMIT') or (ParamName = 'PAGE') then
        Continue;

      if ParamName = 'DATA_INICIO' then
      begin
        if (not ParamValue.IsEmpty) and TPdvSchemaService.ParseIsoDate(ParamValue, DataIni) then
          HasDataIni := True;
        Continue;
      end;

      if ParamName = 'DATA_FIM' then
      begin
        if (not ParamValue.IsEmpty) and TPdvSchemaService.ParseIsoDate(ParamValue, DataFim) then
          HasDataFim := True;
        Continue;
      end;

      if ParamName = 'ORIGEM' then
      begin
        OrigemFiltro := ParamValue.Trim.ToUpper;
        if not OrigemFiltro.IsEmpty then
        begin
          if OrigemFiltro = 'SITE' then
            Filtros.Add('(UPPER(COALESCE(P.PED_ORIGEM, '''')) = ''SITE'' OR COALESCE(TRIM(P.PED_ORIGEM), '''') = '''')')
          else
            Filtros.Add('UPPER(COALESCE(P.PED_ORIGEM, '''')) = :ORIGEM');
        end;
        Continue;
      end;

      if ParamName = 'INCLUIR_ABERTOS' then
      begin
        IncluirAbertos := (ParamValue.Trim.ToLower = 'true') or (ParamValue.Trim = '1');
        Continue;
      end;

      if ParamName = 'INCLUIR_EM_ABERTO' then
      begin
        IncluirEmAberto := (ParamValue.Trim.ToLower = 'true') or (ParamValue.Trim = '1');
        Continue;
      end;

      if ParamName = 'APENAS_DELIVERY' then
      begin
        ApenasDelivery := (ParamValue.Trim.ToLower = 'true') or (ParamValue.Trim = '1');
        Continue;
      end;

      if not TPdvSchemaService.IsAllowedColumn(
        ParamName,
        ['PED_CODIGO', 'PED_DATA', 'PED_CLI', 'PED_VALOR', 'PED_OBS', 'PED_TROCO',
         'PED_TAXA_ENTREGA', 'PED_CLI_NOME', 'PED_END_ENTREGA', 'PED_TIPO_PGM',
         'PED_ESTADO', 'PED_VLR_PAGO', 'PED_CPF_CNPJ', 'PED_MESA', 'PED_ORIGEM',
         'PED_STATUS_FICHA', 'PED_DESCONTO', 'PED_PAGO']
      ) then
        Continue;

      if not ParamValue.IsEmpty then
      begin
        Idx := ValoresFiltro.Count;
        ValoresFiltro.Add('%' + ParamValue + '%');
        Filtros.Add(Format('P.%s LIKE :FLT_%d', [ParamName, Idx]));
      end;
    end;

    if IncluirEmAberto then
    begin
      if HasDataIni and HasDataFim then
        Filtros.Add('((P.PED_DATA >= :DATA_INICIO AND P.PED_DATA <= :DATA_FIM) OR COALESCE(TRIM(P.PED_ESTADO), ''0'') IN (''0'', ''1'', ''2''))')
      else if HasDataIni then
        Filtros.Add('(P.PED_DATA >= :DATA_INICIO OR COALESCE(TRIM(P.PED_ESTADO), ''0'') IN (''0'', ''1'', ''2''))')
      else if HasDataFim then
        Filtros.Add('(P.PED_DATA <= :DATA_FIM OR COALESCE(TRIM(P.PED_ESTADO), ''0'') IN (''0'', ''1'', ''2''))');
    end
    else
    begin
      if HasDataIni then
        Filtros.Add('P.PED_DATA >= :DATA_INICIO');
      if HasDataFim then
        Filtros.Add('P.PED_DATA <= :DATA_FIM');
    end;

    if ApenasDelivery then
      Filtros.Add('(UPPER(COALESCE(TRIM(P.PED_ORIGEM), '''')) IN (''SITE'', ''PDV_DELIVERY'', '''') AND COALESCE(TRIM(P.PED_ESTADO), ''0'') <> ''4'')');

    if not IncluirAbertos then
      Filtros.Add('COALESCE(P.PED_STATUS_FICHA, '''') <> ''A''');

    WhereClause := '';
    if Filtros.Count > 0 then
      WhereClause := 'WHERE ' + String.Join(' AND ', Filtros.ToStringArray) + ' ';

    if Limite > 0 then
    begin
      SQL.Append('SELECT P_PAG.*, E.* FROM (');
      SQL.Append(Format('SELECT FIRST %d SKIP %d P.* FROM PEDIDOS P ', [Limite, Pular]));
      SQL.Append(WhereClause);
      SQL.Append('ORDER BY P.PED_CODIGO DESC');
      SQL.Append(') P_PAG ');
      SQL.Append('LEFT JOIN PED_EST E ON E.PE_PED = P_PAG.PED_CODIGO AND COALESCE(E.PE_ESTADO, ''A'') <> ''E'' ');
      SQL.Append('ORDER BY P_PAG.PED_CODIGO DESC, E.PE_CODIGO ASC');
    end
    else
    begin
      SQL.Append('SELECT P.*, E.* FROM PEDIDOS P ');
      SQL.Append('LEFT JOIN PED_EST E ON E.PE_PED = P.PED_CODIGO AND COALESCE(E.PE_ESTADO, ''A'') <> ''E'' ');
      SQL.Append(WhereClause);
      SQL.Append('ORDER BY P.PED_CODIGO DESC, E.PE_CODIGO ASC');
    end;

    Query.Clear;
    Query.Add(SQL.ToString);
    if HasDataIni then
      Query.AddParam('DATA_INICIO', DataIni);
    if HasDataFim then
      Query.AddParam('DATA_FIM', DataFim);
    if (not OrigemFiltro.IsEmpty) and (OrigemFiltro <> 'SITE') then
      Query.AddParam('ORIGEM', OrigemFiltro);
    for Idx := 0 to ValoresFiltro.Count - 1 do
      Query.AddParam('FLT_' + IntToStr(Idx), ValoresFiltro[Idx]);

    Query.Open;

    LastPedidoID := -1;
    Query.Dataset.First;
    while not Query.Dataset.Eof do
    begin
      CurrentPedidoID := Query.Dataset.FieldByName('PED_CODIGO').AsInteger;

      if CurrentPedidoID <> LastPedidoID then
      begin
        if Assigned(PedidoJson) then
        begin
          PedidoJson.AddPair('itens', ItensArray);
          aJson.Add(PedidoJson);
        end;
        PedidoJson := TJSONObject.Create;
        ItensArray := TJSONArray.Create;
        PagArray := TJSONArray.Create;

        OrigemVal := Query.Dataset.FieldByName('PED_ORIGEM').AsString.Trim;
        if OrigemVal.IsEmpty then
          OrigemVal := 'SITE';

        VlrPagoVal := Query.Dataset.FieldByName('PED_VLR_PAGO').AsCurrency;
        PagoVal := Query.Dataset.FieldByName('PED_PAGO').AsString.Trim.ToUpper;
        if PagoVal.IsEmpty then
        begin
          if VlrPagoVal > 0 then
            PagoVal := 'S'
          else
            PagoVal := 'N';
        end;

        PedidoJson.AddPair('codigo', TJSONNumber.Create(CurrentPedidoID));
        PedidoJson.AddPair('cli_nome', Query.Dataset.FieldByName('PED_CLI_NOME').AsString);
        PedidoJson.AddPair('valor', TJSONNumber.Create(Query.Dataset.FieldByName('PED_VALOR').AsFloat));
        PedidoJson.AddPair('data', LocalToUTC_ISO8601(Query.Dataset.FieldByName('PED_DATA').AsDateTime));
        PedidoJson.AddPair('data_iso', TPdvSchemaService.DateToIsoStr(Query.Dataset.FieldByName('PED_DATA').AsDateTime));
        PedidoJson.AddPair('cli', TJSONNumber.Create(Query.Dataset.FieldByName('PED_CLI').AsInteger));
        PedidoJson.AddPair('obs', Query.Dataset.FieldByName('PED_OBS').AsString);
        PedidoJson.AddPair('troco', TJSONNumber.Create(Query.Dataset.FieldByName('PED_TROCO').AsCurrency));
        PedidoJson.AddPair('taxa_entrega', TJSONNumber.Create(Query.Dataset.FieldByName('PED_TAXA_ENTREGA').AsCurrency));
        PedidoJson.AddPair('end_entrega', Query.Dataset.FieldByName('PED_END_ENTREGA').AsString);
        PedidoJson.AddPair('tipo_pgm', TJSONNumber.Create(Query.Dataset.FieldByName('PED_TIPO_PGM').AsInteger));
        PedidoJson.AddPair('hora', TJSONNumber.Create(Query.Dataset.FieldByName('PED_HORA').AsDateTime));
        PedidoJson.AddPair('hora_str', TPdvSchemaService.TimeToStrSafe(Query.Dataset.FieldByName('PED_HORA').AsDateTime));
        PedidoJson.AddPair('tempo_previsto', TJSONNumber.Create(Query.Dataset.FieldByName('PED_TEMPO_PREVISTO').AsDateTime));
        PedidoJson.AddPair('cpf_cnpj', Query.Dataset.FieldByName('PED_CPF_CNPJ').AsString);
        PedidoJson.AddPair('estado', Query.Dataset.FieldByName('PED_ESTADO').AsString);
        PedidoJson.AddPair('vlr_pago', TJSONNumber.Create(VlrPagoVal));
        PedidoJson.AddPair('mesa', TJSONNumber.Create(Query.Dataset.FieldByName('PED_MESA').AsInteger));
        PedidoJson.AddPair('origem', OrigemVal);
        PedidoJson.AddPair('status_ficha', Query.Dataset.FieldByName('PED_STATUS_FICHA').AsString.Trim);
        PedidoJson.AddPair('desconto', TJSONNumber.Create(Query.Dataset.FieldByName('PED_DESCONTO').AsCurrency));
        PedidoJson.AddPair('pago', PagoVal);
        PedidoJson.AddPair('pagamentos', PagArray);

        if not PagMap.ContainsKey(CurrentPedidoID) then
        begin
          PedidoIds.Add(CurrentPedidoID);
          PagMap.Add(CurrentPedidoID, PagArray);
        end;

        LastPedidoID := CurrentPedidoID;
      end;

      if not Query.Dataset.FieldByName('PE_CODIGO').IsNull then
      begin
        PeCodigo := Query.Dataset.FieldByName('PE_CODIGO').AsInteger;
        ItemObj := TJSONObject.Create;
        ItemObj.AddPair('codigo', TJSONNumber.Create(PeCodigo));
        ItemObj.AddPair('nome', Query.Dataset.FieldByName('PE_NOME').AsString);
        ItemObj.AddPair('quantidade', TJSONNumber.Create(Query.Dataset.FieldByName('PE_QUANTIDADE').AsFloat));
        ItemObj.AddPair('valor', TJSONNumber.Create(Query.Dataset.FieldByName('PE_VALOR').AsFloat));
        ItemObj.AddPair('pro', TJSONNumber.Create(Query.Dataset.FieldByName('PE_PRO').AsInteger));
        ItemObj.AddPair('ped', TJSONNumber.Create(Query.Dataset.FieldByName('PE_PED').AsInteger));
        ItemObj.AddPair('embalagem', Query.Dataset.FieldByName('PE_EMBALAGEM').AsString);
        ItemObj.AddPair('gra', TJSONNumber.Create(Query.Dataset.FieldByName('PE_GRA').AsInteger));
        ItemObj.AddPair('estado', Query.Dataset.FieldByName('PE_ESTADO').AsString);
        ItemObj.AddPair('obs', Query.Dataset.FieldByName('PE_OBS').AsString);
        ItemObj.AddPair('hora', TJSONNumber.Create(Query.Dataset.FieldByName('PE_HORA').AsDateTime));

        if not ItemMap.ContainsKey(PeCodigo) then
        begin
          ItemIds.Add(PeCodigo);
          ItemMap.Add(PeCodigo, ItemObj);
        end;
        ItensArray.Add(ItemObj);
      end;

      Query.Dataset.Next;
    end;

    if Assigned(PedidoJson) then
    begin
      PedidoJson.AddPair('itens', ItensArray);
      aJson.Add(PedidoJson);
    end;

    CarregarPagamentosEmLote(PedidoIds, PagMap);
    CarregarAdicionaisEmLote(ItemIds, ItemMap);

    Res.Send<TJSONArray>(aJson);
  finally
    ItemMap.Free;
    PagMap.Free;
    ItemIds.Free;
    PedidoIds.Free;
    ValoresFiltro.Free;
    Filtros.Free;
    SQL.Free;
  end;
end;

class function TPedidosController.BuscaItens(CodPedido: integer): TList<TPedEst>;
var
  Query: iQuery;
  Item: TPedEst;
begin
  Result := TList<TPedEst>.Create;
  Query := TDatabase.Query;
  Query.Open('SELECT PE_CODIGO FROM PED_EST WHERE PE_PED = ' + CodPedido.ToString + ' AND COALESCE(PE_ESTADO, ''A'') <> ''E''');
  Query.DataSet.First;
  while not Query.DataSet.Eof do
  begin
    Item := TPedEst.Create(TDatabase.Connection);
    Item.BuscaDadosTabela(Query.DataSet.FieldByName('PE_CODIGO').AsInteger);
    Result.Add(Item);
    Query.DataSet.Next;
  end;
end;

class procedure TPedidosController.GetForID(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  Pedidos: TPedidos;
  id: Integer;
  ResObj: TJSONObject;
begin
  TPdvSchemaService.GarantirEstrutura;
  id := Req.Params.Items['id'].ToInteger();
  Pedidos := nil;
  try
    Pedidos := TPedidos.Create(TDatabase.Connection);
    Pedidos.CriaTabela;
    Pedidos.BuscaDadosTabela(id);
    ResObj := Pedidos.ToJsonObject;
    ResObj.AddPair('pagamentos', BuscaPagamentosJson(id));
    Res.Send<TJSONObject>(ResObj);
  finally
    Pedidos.DisposeOf;
  end;
end;

class procedure TPedidosController.GetForIDCliente(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  Query: iQuery;
  SQL: TStringBuilder;
  aJson, ItensArray: TJSONArray;
  PedidoJson, ItemObj: TJSONObject;
  LastPedidoID, CurrentPedidoID, PeCodigo: Integer;
  idCliente: Integer;
  ItemIds: TList<Integer>;
  ItemMap: TDictionary<Integer, TJSONObject>;
begin
  TPdvSchemaService.GarantirEstrutura;
  idCliente := StrToIntDef(Req.Params.Items['id'], 0);
  Query := TDatabase.Query;
  SQL := TStringBuilder.Create;
  aJson := TJSONArray.Create;
  ItemIds := TList<Integer>.Create;
  ItemMap := TDictionary<Integer, TJSONObject>.Create;
  PedidoJson := nil;
  ItensArray := nil;
  try
    SQL.Append('SELECT P.*, E.* FROM PEDIDOS P ');
    SQL.Append('LEFT JOIN PED_EST E ON E.PE_PED = P.PED_CODIGO AND COALESCE(E.PE_ESTADO, ''A'') <> ''E'' ');
    SQL.Append('WHERE P.PED_CLI = :CLI_ID ');
    SQL.Append('ORDER BY P.PED_CODIGO DESC, E.PE_CODIGO ASC');
    Query.Clear;
    Query.Add(SQL.ToString);
    Query.AddParam('CLI_ID', idCliente);
    Query.Open;

    LastPedidoID := -1;
    Query.Dataset.First;
    while not Query.Dataset.Eof do
    begin
      CurrentPedidoID := Query.Dataset.FieldByName('PED_CODIGO').AsInteger;

      if CurrentPedidoID <> LastPedidoID then
      begin
        if Assigned(PedidoJson) then
        begin
          PedidoJson.AddPair('itens', ItensArray);
          aJson.Add(PedidoJson);
        end;
        PedidoJson := TJSONObject.Create;
        ItensArray := TJSONArray.Create;
        PedidoJson.AddPair('codigo', TJSONNumber.Create(CurrentPedidoID));
        PedidoJson.AddPair('cli_nome', Query.Dataset.FieldByName('PED_CLI_NOME').AsString);
        PedidoJson.AddPair('valor', TJSONNumber.Create(Query.Dataset.FieldByName('PED_VALOR').AsFloat));
        PedidoJson.AddPair('data', LocalToUTC_ISO8601(Query.Dataset.FieldByName('PED_DATA').AsDateTime));
        PedidoJson.AddPair('cli', TJSONNumber.Create(Query.Dataset.FieldByName('PED_CLI').AsInteger));
        PedidoJson.AddPair('obs', Query.Dataset.FieldByName('PED_OBS').AsString);
        PedidoJson.AddPair('troco', TJSONNumber.Create(Query.Dataset.FieldByName('PED_TROCO').AsCurrency));
        PedidoJson.AddPair('taxa_entrega', TJSONNumber.Create(Query.Dataset.FieldByName('PED_TAXA_ENTREGA').AsCurrency));
        PedidoJson.AddPair('end_entrega', Query.Dataset.FieldByName('PED_END_ENTREGA').AsString);
        PedidoJson.AddPair('tipo_pgm', TJSONNumber.Create(Query.Dataset.FieldByName('PED_TIPO_PGM').AsInteger));
        PedidoJson.AddPair('hora', TJSONNumber.Create(Query.Dataset.FieldByName('PED_HORA').AsDateTime));
        PedidoJson.AddPair('tempo_previsto', TJSONNumber.Create(Query.Dataset.FieldByName('PED_TEMPO_PREVISTO').AsDateTime));
        PedidoJson.AddPair('cpf_cnpj', Query.Dataset.FieldByName('PED_CPF_CNPJ').AsString);
        PedidoJson.AddPair('estado', Query.Dataset.FieldByName('PED_ESTADO').AsString);
        PedidoJson.AddPair('vlr_pago', TJSONNumber.Create(Query.Dataset.FieldByName('PED_VLR_PAGO').AsCurrency));
        PedidoJson.AddPair('desconto', TJSONNumber.Create(Query.Dataset.FieldByName('PED_DESCONTO').AsCurrency));
        PedidoJson.AddPair('origem', Query.Dataset.FieldByName('PED_ORIGEM').AsString);
        PedidoJson.AddPair('pago', Query.Dataset.FieldByName('PED_PAGO').AsString.Trim);

        LastPedidoID := CurrentPedidoID;
      end;

      if not Query.Dataset.FieldByName('PE_CODIGO').IsNull then
      begin
        PeCodigo := Query.Dataset.FieldByName('PE_CODIGO').AsInteger;
        ItemObj := TJSONObject.Create;
        ItemObj.AddPair('codigo', TJSONNumber.Create(PeCodigo));
        ItemObj.AddPair('nome', Query.Dataset.FieldByName('PE_NOME').AsString);
        ItemObj.AddPair('quantidade', TJSONNumber.Create(Query.Dataset.FieldByName('PE_QUANTIDADE').AsFloat));
        ItemObj.AddPair('valor', TJSONNumber.Create(Query.Dataset.FieldByName('PE_VALOR').AsFloat));
        ItemObj.AddPair('pro', TJSONNumber.Create(Query.Dataset.FieldByName('PE_PRO').AsInteger));
        ItemObj.AddPair('ped', TJSONNumber.Create(Query.Dataset.FieldByName('PE_PED').AsInteger));
        ItemObj.AddPair('embalagem', Query.Dataset.FieldByName('PE_EMBALAGEM').AsString);
        ItemObj.AddPair('gra', TJSONNumber.Create(Query.Dataset.FieldByName('PE_GRA').AsInteger));
        ItemObj.AddPair('estado', Query.Dataset.FieldByName('PE_ESTADO').AsString);
        ItemObj.AddPair('obs', Query.Dataset.FieldByName('PE_OBS').AsString);
        ItemObj.AddPair('hora', TJSONNumber.Create(Query.Dataset.FieldByName('PE_HORA').AsDateTime));

        if not ItemMap.ContainsKey(PeCodigo) then
        begin
          ItemIds.Add(PeCodigo);
          ItemMap.Add(PeCodigo, ItemObj);
        end;
        ItensArray.Add(ItemObj);
      end;

      Query.Dataset.Next;
    end;

    if Assigned(PedidoJson) then
    begin
      PedidoJson.AddPair('itens', ItensArray);
      aJson.Add(PedidoJson);
    end;

    CarregarAdicionaisEmLote(ItemIds, ItemMap);

    Res.Send<TJSONArray>(aJson);
  finally
    ItemMap.Free;
    ItemIds.Free;
    SQL.Free;
  end;
end;

class procedure TPedidosController.Post(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  Pedidos: TPedidos;
  PedidosResponse: TPedidosResponse;
  Itens: TArray<TPedEstResponse>;
  i, a, p: Integer;
  BodyJson: TJSONObject;
  PagArr: TJSONArray;
  PagObj: TJSONObject;
  TxQuery, QueryCheck: iQuery;
  OrigemStr, PagoStr, StatusFichaStr, ProNome, AdiNome, ItemEstadoStr: string;
  DescontoVal, SomaPagValor, SomaPagTroco, TotalLiquido: Double;
  SubtotalCalculado, PrecoUnitario, ProValor, SubValor, SubPeso, AdiValor: Double;
  QtdAdi, QtdAdiTotal, SomaAdiItem: Double;
  PrimeiroTipoPgm, TipoPgmPag, CodPag, CodItem, CodAdi, CliIdSessao, ProEstado: Integer;
  EhAdmin: Boolean;
  ResJson: TJSONObject;
begin
  TPdvSchemaService.GarantirEstrutura;
  EhAdmin := IsAdminSession(Req);
  CliIdSessao := 0;
  if not EhAdmin then
  begin
    CliIdSessao := GetCustomerIdFromSession(Req);
    if CliIdSessao <= 0 then
    begin
      Res.Send<TJSONObject>(TJSONObject.Create.AddPair('error', 'Cliente nao autenticado'))
         .Status(THTTPStatus.Forbidden);
      Exit;
    end;
  end;

  Pedidos := nil;
  PedidosResponse := nil;
  BodyJson := nil;
  try
    PedidosResponse := TPedidosResponse.FromJsonString(Req.Body);
    BodyJson := ParseJsonObjectSafe(Req.Body);

    Pedidos := TPedidos.Create(TDatabase.Connection);
    Pedidos.CriaTabela;

    if not EhAdmin then
    begin
      if Length(PedidosResponse.Itens) = 0 then
      begin
        Res.Send<TJSONObject>(TJSONObject.Create.AddPair('error', 'Pedido deve conter ao menos um item'))
           .Status(THTTPStatus.BadRequest);
        Exit;
      end;

      SubtotalCalculado := 0;
      Itens := TArray<TPedEstResponse>(PedidosResponse.Itens);
      for i := Low(Itens) to High(Itens) do
      begin
        if Itens[i].Quantidade <= 0 then
        begin
          Res.Send<TJSONObject>(TJSONObject.Create.AddPair('error', 'Quantidade invalida'))
             .Status(THTTPStatus.BadRequest);
          Exit;
        end;

        QueryCheck := TDatabase.Query;
        QueryCheck.Clear;
        QueryCheck.Add('SELECT PRO_CODIGO, PRO_NOME, PRO_VALOR, PRO_ESTADO FROM PRODUTOS WHERE PRO_CODIGO = :PRO');
        QueryCheck.AddParam('PRO', Itens[i].Pro);
        QueryCheck.Open;
        if QueryCheck.DataSet.IsEmpty then
        begin
          Res.Send<TJSONObject>(TJSONObject.Create.AddPair('error', 'Produto nao encontrado'))
             .Status(THTTPStatus.BadRequest);
          Exit;
        end;

        ProEstado := QueryCheck.DataSet.FieldByName('PRO_ESTADO').AsInteger;
        if ProEstado <> 1 then
        begin
          Res.Send<TJSONObject>(TJSONObject.Create.AddPair('error', 'Produto indisponivel'))
             .Status(THTTPStatus.BadRequest);
          Exit;
        end;

        ProNome := QueryCheck.DataSet.FieldByName('PRO_NOME').AsString;
        ProValor := QueryCheck.DataSet.FieldByName('PRO_VALOR').AsFloat;

        if Itens[i].Gra > 0 then
        begin
          QueryCheck.Clear;
          QueryCheck.Add('SELECT SUB_CODIGO, SUB_VALOR, SUB_PESO FROM SUBPRODUTOS WHERE SUB_CODIGO = :SUB AND SUB_COD_PRO = :PRO');
          QueryCheck.AddParam('SUB', Itens[i].Gra);
          QueryCheck.AddParam('PRO', Itens[i].Pro);
          QueryCheck.Open;
          if QueryCheck.DataSet.IsEmpty then
          begin
            Res.Send<TJSONObject>(TJSONObject.Create.AddPair('error', 'Opcao de peso/tamanho invalida'))
               .Status(THTTPStatus.BadRequest);
            Exit;
          end;
          SubValor := QueryCheck.DataSet.FieldByName('SUB_VALOR').AsFloat;
          SubPeso := QueryCheck.DataSet.FieldByName('SUB_PESO').AsFloat;
          if (ProValor > 0) and (SubPeso > 0) then
            PrecoUnitario := RoundTo((ProValor * SubPeso) / 1000, -2)
          else
            PrecoUnitario := RoundTo(SubValor, -2);
        end
        else
          PrecoUnitario := RoundTo(ProValor, -2);

        Itens[i].Valor := PrecoUnitario;
        if Trim(Itens[i].Nome).IsEmpty then
          Itens[i].Nome := ProNome;

        SomaAdiItem := 0;
        if Length(Itens[i].Adicionais) > 0 then
        begin
          for a := Low(Itens[i].Adicionais) to High(Itens[i].Adicionais) do
          begin
            QtdAdi := Itens[i].Adicionais[a].Quantidade;
            if QtdAdi <= 0 then
              QtdAdi := 1;

            QueryCheck.Clear;
            QueryCheck.Add('SELECT ADI_CODIGO, ADI_NOME, ADI_VALOR FROM ADICIONAIS WHERE ADI_CODIGO = :ADI');
            QueryCheck.AddParam('ADI', Itens[i].Adicionais[a].Codigo);
            QueryCheck.Open;
            if QueryCheck.DataSet.IsEmpty then
            begin
              Res.Send<TJSONObject>(TJSONObject.Create.AddPair('error', 'Adicional nao encontrado'))
                 .Status(THTTPStatus.BadRequest);
              Exit;
            end;

            AdiNome := QueryCheck.DataSet.FieldByName('ADI_NOME').AsString;
            AdiValor := RoundTo(QueryCheck.DataSet.FieldByName('ADI_VALOR').AsFloat, -2);
            QtdAdiTotal := QtdAdi * Itens[i].Quantidade;

            Itens[i].Adicionais[a].Valor := AdiValor;
            Itens[i].Adicionais[a].Nome := AdiNome;
            Itens[i].Adicionais[a].Quantidade := QtdAdiTotal;

            SomaAdiItem := SomaAdiItem + (AdiValor * QtdAdiTotal);
          end;
        end;

        SubtotalCalculado := SubtotalCalculado +
          RoundTo(PrecoUnitario * Itens[i].Quantidade, -2) +
          RoundTo(SomaAdiItem, -2);
      end;
    end;

    Pedidos.Data := Date;
    Pedidos.Cli := PedidosResponse.Cli;
    Pedidos.Valor := Max(0, PedidosResponse.Valor);
    Pedidos.Obs := Copy(PedidosResponse.Obs, 1, 100);
    Pedidos.Troco := Max(0, PedidosResponse.Troco);
    Pedidos.Taxa_entrega := Max(0, PedidosResponse.Taxa_entrega);
    Pedidos.Cli_nome := PedidosResponse.Cli_nome;
    Pedidos.End_entrega := PedidosResponse.End_entrega;
    Pedidos.Tipo_pgm := PedidosResponse.Tipo_pgm;
    Pedidos.Hora := Now;
    Pedidos.Tempo_previsto := PedidosResponse.Tempo_previsto;
    Pedidos.Cpf_cnpj := PedidosResponse.Cpf_cnpj;
    Pedidos.Estado := PedidosResponse.Estado;
    Pedidos.Vlr_pago := Max(0, PedidosResponse.Vlr_pago);

    // Novos campos PDV (lidos do DTO ou fallback do JSON bruto)
    Pedidos.Mesa := GetJsonInt(BodyJson, 'mesa', 'Mesa', PedidosResponse.Mesa);
    OrigemStr := GetJsonStr(BodyJson, 'origem', 'Origem', PedidosResponse.Origem).Trim.ToUpper;
    if OrigemStr.IsEmpty then
      OrigemStr := 'SITE';
    Pedidos.Origem := OrigemStr;

    StatusFichaStr := GetJsonStr(BodyJson, 'status_ficha', 'Status_ficha', PedidosResponse.Status_ficha).Trim.ToUpper;
    if StatusFichaStr.IsEmpty and ((OrigemStr = 'PDV_BALCAO') or (OrigemStr = 'PDV_DELIVERY')) then
      StatusFichaStr := 'F';
    Pedidos.Status_ficha := StatusFichaStr;

    DescontoVal := Max(0, GetJsonFloat(BodyJson, 'desconto', 'Desconto', PedidosResponse.Desconto));
    DescontoVal := Min(DescontoVal, Pedidos.Valor + Pedidos.Taxa_entrega);
    Pedidos.Desconto := DescontoVal;

    PagoStr := GetJsonStr(BodyJson, 'pago', 'Pago', PedidosResponse.Pago).Trim.ToUpper;
    if PagoStr.IsEmpty then
    begin
      if Pedidos.Vlr_pago > 0 then
        PagoStr := 'S'
      else
        PagoStr := 'N';
    end;
    Pedidos.Pago := PagoStr;

    if not EhAdmin then
    begin
      Pedidos.Cli := CliIdSessao;
      Pedidos.Origem := 'SITE';
      Pedidos.Mesa := 0;
      Pedidos.Status_ficha := '';
      Pedidos.Estado := '0';
      Pedidos.Valor := RoundTo(SubtotalCalculado, -2);
      Pedidos.Desconto := 0;
      Pedidos.Taxa_entrega := 5.00;
      Pedidos.Pago := 'N';
      Pedidos.Vlr_pago := 0;
      Pedidos.Troco := Max(0, PedidosResponse.Troco);
    end;

    // Pre-calcula resumo de pagamentos (apenas admin/PDV) antes do INSERT do pedido pai
    PagArr := GetJsonArrayCI(BodyJson, 'pagamentos', 'Pagamentos');
    if EhAdmin and (PagArr <> nil) and (PagArr.Count > 0) then
    begin
      SomaPagValor := 0;
      SomaPagTroco := 0;
      PrimeiroTipoPgm := 0;
      for p := 0 to PagArr.Count - 1 do
      begin
        if not (PagArr.Items[p] is TJSONObject) then Continue;
        PagObj := TJSONObject(PagArr.Items[p]);
        TipoPgmPag := GetJsonInt(PagObj, 'tipo_pgm', 'Tipo_pgm', 0);
        if p = 0 then
          PrimeiroTipoPgm := TipoPgmPag;
        SomaPagValor := SomaPagValor + GetJsonFloat(PagObj, 'valor', 'Valor', 0);
        SomaPagTroco := SomaPagTroco + GetJsonFloat(PagObj, 'troco', 'Troco', 0);
      end;

      if PagArr.Count > 1 then
        Pedidos.Tipo_pgm := 9
      else
        Pedidos.Tipo_pgm := PrimeiroTipoPgm;

      if SomaPagTroco > 0 then
        Pedidos.Troco := SomaPagTroco;

      TotalLiquido := Max(0, Pedidos.Valor + Pedidos.Taxa_entrega - DescontoVal);
      if (Pedidos.Pago = 'S') and (Pedidos.Vlr_pago <= 0) then
        Pedidos.Vlr_pago := Min(SomaPagValor, TotalLiquido);
    end;

    // Gravacao atomica em transacao unica (pai antes dos filhos)
    TxQuery := TDatabase.Query;
    TPdvSchemaService.BeginTx(TxQuery);
    try
      Pedidos.Codigo := PedidosResponse.Codigo;
      if Pedidos.Codigo <= 0 then
        Pedidos.Codigo := TPdvSchemaService.NextIdTx(TxQuery, 'PEDIDOS', 'PED_CODIGO');

      TxQuery.Clear;
      TxQuery.Add('INSERT INTO PEDIDOS (');
      TxQuery.Add('  PED_CODIGO, PED_DATA, PED_CLI, PED_VALOR, PED_OBS, PED_TROCO,');
      TxQuery.Add('  PED_TAXA_ENTREGA, PED_CLI_NOME, PED_END_ENTREGA, PED_TIPO_PGM, PED_HORA,');
      TxQuery.Add('  PED_TEMPO_PREVISTO, PED_CPF_CNPJ, PED_ESTADO, PED_VLR_PAGO,');
      TxQuery.Add('  PED_MESA, PED_ORIGEM, PED_STATUS_FICHA, PED_DESCONTO, PED_PAGO');
      TxQuery.Add(') VALUES (');
      TxQuery.Add('  :CODIGO, :DATA, :CLI, :VALOR, :OBS, :TROCO,');
      TxQuery.Add('  :TAXA_ENTREGA, :CLI_NOME, :END_ENTREGA, :TIPO_PGM, :HORA,');
      TxQuery.Add('  :TEMPO_PREVISTO, :CPF_CNPJ, :ESTADO, :VLR_PAGO,');
      TxQuery.Add('  :MESA, :ORIGEM, :STATUS_FICHA, :DESCONTO, :PAGO');
      TxQuery.Add(')');
      TxQuery.AddParam('CODIGO', Pedidos.Codigo);
      TxQuery.AddParam('DATA', Pedidos.Data);
      TxQuery.AddParam('CLI', Pedidos.Cli);
      TxQuery.AddParam('VALOR', Pedidos.Valor);
      TxQuery.AddParam('OBS', Pedidos.Obs);
      TxQuery.AddParam('TROCO', Pedidos.Troco);
      TxQuery.AddParam('TAXA_ENTREGA', Pedidos.Taxa_entrega);
      TxQuery.AddParam('CLI_NOME', Copy(Pedidos.Cli_nome, 1, 200));
      TxQuery.AddParam('END_ENTREGA', Copy(Pedidos.End_entrega, 1, 200));
      TxQuery.AddParam('TIPO_PGM', Pedidos.Tipo_pgm);
      TxQuery.AddParam('HORA', VarFromDateTime(Pedidos.Hora));
      TxQuery.AddParam('TEMPO_PREVISTO', VarFromDateTime(Pedidos.Tempo_previsto));
      TxQuery.AddParam('CPF_CNPJ', Copy(Pedidos.Cpf_cnpj, 1, 18));
      TxQuery.AddParam('ESTADO', Copy(Pedidos.Estado, 1, 30));
      TxQuery.AddParam('VLR_PAGO', Pedidos.Vlr_pago);
      TxQuery.AddParam('MESA', Pedidos.Mesa);
      TxQuery.AddParam('ORIGEM', Copy(Pedidos.Origem, 1, 20));
      TxQuery.AddParam('STATUS_FICHA', Copy(Pedidos.Status_ficha, 1, 1));
      TxQuery.AddParam('DESCONTO', Pedidos.Desconto);
      TxQuery.AddParam('PAGO', Copy(Pedidos.Pago, 1, 1));
      TxQuery.ExecSQL;

      // Itens e adicionais
      if Length(PedidosResponse.Itens) > 0 then
      begin
        Itens := TArray<TPedEstResponse>(PedidosResponse.Itens);
        for i := Low(Itens) to High(Itens) do
        begin
          CodItem := Itens[i].Codigo;
          if CodItem <= 0 then
            CodItem := TPdvSchemaService.NextIdTx(TxQuery, 'PED_EST', 'PE_CODIGO');

          if Itens[i].Estado.Trim.IsEmpty then
            ItemEstadoStr := 'A'
          else
            ItemEstadoStr := Copy(Itens[i].Estado.Trim, 1, 1);

          TxQuery.Clear;
          TxQuery.Add('INSERT INTO PED_EST (');
          TxQuery.Add('  PE_CODIGO, PE_PED, PE_PRO, PE_NOME, PE_QUANTIDADE, PE_VALOR,');
          TxQuery.Add('  PE_EMBALAGEM, PE_GRA, PE_ESTADO, PE_OBS, PE_HORA');
          TxQuery.Add(') VALUES (');
          TxQuery.Add('  :CODIGO, :PED, :PRO, :NOME, :QTD, :VALOR,');
          TxQuery.Add('  :EMB, :GRA, :ESTADO, :OBS, :HORA');
          TxQuery.Add(')');
          TxQuery.AddParam('CODIGO', CodItem);
          TxQuery.AddParam('PED', Pedidos.Codigo);
          TxQuery.AddParam('PRO', Itens[i].Pro);
          TxQuery.AddParam('NOME', Copy(Itens[i].Nome, 1, 120));
          TxQuery.AddParam('QTD', Itens[i].Quantidade);
          TxQuery.AddParam('VALOR', Itens[i].Valor);
          TxQuery.AddParam('EMB', Copy(Itens[i].Embalagem, 1, 10));
          TxQuery.AddParam('GRA', Itens[i].Gra);
          TxQuery.AddParam('ESTADO', ItemEstadoStr);
          TxQuery.AddParam('OBS', Copy(Itens[i].Obs, 1, 100));
          TxQuery.AddParam('HORA', Now);
          TxQuery.ExecSQL;

          if Length(Itens[i].Adicionais) > 0 then
          begin
            for a := Low(Itens[i].Adicionais) to High(Itens[i].Adicionais) do
            begin
              CodAdi := TPdvSchemaService.NextIdTx(TxQuery, 'PED_EST_ADICIONAIS', 'PEA_CODIGO');
              TxQuery.Clear;
              TxQuery.Add('INSERT INTO PED_EST_ADICIONAIS (PEA_CODIGO, PEA_PE, PEA_ADI, PEA_NOME, PEA_QUANTIDADE, PEA_VALOR)');
              TxQuery.Add('VALUES (:CODIGO, :PE, :ADI, :NOME, :QTD, :VALOR)');
              TxQuery.AddParam('CODIGO', CodAdi);
              TxQuery.AddParam('PE', CodItem);
              TxQuery.AddParam('ADI', Itens[i].Adicionais[a].Codigo);
              TxQuery.AddParam('NOME', Copy(Itens[i].Adicionais[a].Nome, 1, 50));
              TxQuery.AddParam('QTD', Itens[i].Adicionais[a].Quantidade);
              TxQuery.AddParam('VALOR', Itens[i].Adicionais[a].Valor);
              TxQuery.ExecSQL;
            end;
          end;
        end;
      end;

      // Pagamentos (apenas admin/PDV)
      if EhAdmin and (PagArr <> nil) and (PagArr.Count > 0) then
      begin
        for p := 0 to PagArr.Count - 1 do
        begin
          if not (PagArr.Items[p] is TJSONObject) then Continue;
          PagObj := TJSONObject(PagArr.Items[p]);
          TipoPgmPag := GetJsonInt(PagObj, 'tipo_pgm', 'Tipo_pgm', 0);

          CodPag := TPdvSchemaService.NextIdTx(TxQuery, 'PED_PAGAMENTOS', 'PP_CODIGO');
          TxQuery.Clear;
          TxQuery.Add('INSERT INTO PED_PAGAMENTOS (PP_CODIGO, PP_PED, PP_TIPO_PGM, PP_VALOR, PP_TROCO)');
          TxQuery.Add('VALUES (:CODIGO, :PED, :TIPO, :VALOR, :TROCO)');
          TxQuery.AddParam('CODIGO', CodPag);
          TxQuery.AddParam('PED', Pedidos.Codigo);
          TxQuery.AddParam('TIPO', TipoPgmPag);
          TxQuery.AddParam('VALOR', GetJsonFloat(PagObj, 'valor', 'Valor', 0));
          TxQuery.AddParam('TROCO', GetJsonFloat(PagObj, 'troco', 'Troco', 0));
          TxQuery.ExecSQL;
        end;
      end;

      TPdvSchemaService.CommitTx(TxQuery);
    except
      TPdvSchemaService.RollbackTx(TxQuery);
      raise;
    end;

    PedidosResponse.Codigo := Pedidos.Codigo;
    ResJson := PedidosResponse.ToJsonObject;
    ResJson.RemovePair('codigo');
    ResJson.AddPair('codigo', TJSONNumber.Create(Pedidos.Codigo));
    ResJson.RemovePair('valor');
    ResJson.AddPair('valor', TJSONNumber.Create(Pedidos.Valor));
    ResJson.RemovePair('taxa_entrega');
    ResJson.AddPair('taxa_entrega', TJSONNumber.Create(Pedidos.Taxa_entrega));
    ResJson.RemovePair('origem');
    ResJson.AddPair('origem', Pedidos.Origem);
    ResJson.RemovePair('desconto');
    ResJson.AddPair('desconto', TJSONNumber.Create(Pedidos.Desconto));
    ResJson.RemovePair('pago');
    ResJson.AddPair('pago', Pedidos.Pago);
    ResJson.RemovePair('tipo_pgm');
    ResJson.AddPair('tipo_pgm', TJSONNumber.Create(Pedidos.Tipo_pgm));
    ResJson.RemovePair('vlr_pago');
    ResJson.AddPair('vlr_pago', TJSONNumber.Create(Pedidos.Vlr_pago));
    ResJson.RemovePair('pagamentos');
    ResJson.AddPair('pagamentos', BuscaPagamentosJson(Pedidos.Codigo));
    Res.Send<TJSONObject>(ResJson).Status(THTTPStatus.Created);
  finally
    BodyJson.Free;
    PedidosResponse.Free;
    Pedidos.DisposeOf;
  end;
end;

class procedure TPedidosController.Put(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  Pedidos: TPedidos;
  QueryExist: iQuery;
  BodyJson: TJSONObject;
begin
  TPdvSchemaService.GarantirEstrutura;
  Pedidos := nil;
  BodyJson := nil;
  try
    BodyJson := ParseJsonObjectSafe(Req.Body);
    Pedidos := TPedidos.Create(TDatabase.Connection).fromJson<TPedidos>(Req.Body);
    Pedidos.CriaTabela;

    // Preserva metadados do PDV se payload parcial (ex.: mudanca de status no Kanban)
    if Pedidos.Codigo > 0 then
    begin
      QueryExist := TDatabase.Query;
      QueryExist.Clear;
      QueryExist.Add('SELECT PED_MESA, PED_ORIGEM, PED_STATUS_FICHA, PED_DESCONTO, PED_PAGO');
      QueryExist.Add('FROM PEDIDOS WHERE PED_CODIGO = :CODIGO');
      QueryExist.AddParam('CODIGO', Pedidos.Codigo);
      QueryExist.Open;
      if not QueryExist.DataSet.IsEmpty then
      begin
        if (BodyJson = nil) or ((BodyJson.GetValue('mesa') = nil) and (BodyJson.GetValue('Mesa') = nil)) then
          Pedidos.Mesa := QueryExist.DataSet.FieldByName('PED_MESA').AsInteger;
        if (BodyJson = nil) or ((BodyJson.GetValue('origem') = nil) and (BodyJson.GetValue('Origem') = nil)) then
          Pedidos.Origem := QueryExist.DataSet.FieldByName('PED_ORIGEM').AsString;
        if (BodyJson = nil) or ((BodyJson.GetValue('status_ficha') = nil) and (BodyJson.GetValue('Status_ficha') = nil)) then
          Pedidos.Status_ficha := QueryExist.DataSet.FieldByName('PED_STATUS_FICHA').AsString;
        if (BodyJson = nil) or ((BodyJson.GetValue('desconto') = nil) and (BodyJson.GetValue('Desconto') = nil)) then
          Pedidos.Desconto := QueryExist.DataSet.FieldByName('PED_DESCONTO').AsCurrency;
        if (BodyJson = nil) or ((BodyJson.GetValue('pago') = nil) and (BodyJson.GetValue('Pago') = nil)) then
          Pedidos.Pago := QueryExist.DataSet.FieldByName('PED_PAGO').AsString;
      end;
    end;

    Pedidos.SalvaNoBanco(1);
    Res.Send<TJSONObject>(Pedidos.ToJsonObject);
  finally
    BodyJson.Free;
    Pedidos.DisposeOf;
  end;
end;

class procedure TPedidosController.Cancelar(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  Id, CodMesa: Integer;
  TxQuery: iQuery;
  ResObj: TJSONObject;
begin
  TPdvSchemaService.GarantirEstrutura;
  Id := Req.Params.Items['id'].ToInteger();

  TxQuery := TDatabase.Query;
  TPdvSchemaService.BeginTx(TxQuery);
  try
    TxQuery.Clear;
    TxQuery.Add('SELECT PED_CODIGO, PED_MESA FROM PEDIDOS WHERE PED_CODIGO = :ID');
    TxQuery.AddParam('ID', Id);
    TxQuery.Open;

    if TxQuery.DataSet.IsEmpty then
    begin
      TPdvSchemaService.RollbackTx(TxQuery);
      Res.Send(TJSONObject.Create.AddPair('error', 'Pedido nao encontrado')).Status(THTTPStatus.NotFound);
      Exit;
    end;

    CodMesa := TxQuery.DataSet.FieldByName('PED_MESA').AsInteger;

    TxQuery.Clear;
    TxQuery.Add('UPDATE PEDIDOS SET PED_ESTADO = ''4'', PED_STATUS_FICHA = ''E'' WHERE PED_CODIGO = :ID');
    TxQuery.AddParam('ID', Id);
    TxQuery.ExecSQL;

    if CodMesa > 0 then
    begin
      TxQuery.Clear;
      TxQuery.Add('SELECT FIRST 1 1 FROM PEDIDOS WHERE PED_MESA = :MESA AND PED_STATUS_FICHA = ''A''');
      TxQuery.AddParam('MESA', CodMesa);
      TxQuery.Open;
      if TxQuery.DataSet.IsEmpty then
      begin
        TxQuery.Clear;
        TxQuery.Add('UPDATE MESAS SET MES_ESTADO = ''A'' WHERE MES_CODIGO = :MESA');
        TxQuery.AddParam('MESA', CodMesa);
        TxQuery.ExecSQL;
      end;
    end;

    TPdvSchemaService.CommitTx(TxQuery);
  except
    TPdvSchemaService.RollbackTx(TxQuery);
    raise;
  end;

  ResObj := TJSONObject.Create;
  ResObj.AddPair('codigo', TJSONNumber.Create(Id));
  ResObj.AddPair('estado', '4');
  ResObj.AddPair('status_ficha', 'E');
  Res.Send<TJSONObject>(ResObj).Status(THTTPStatus.OK);
end;

class procedure TPedidosController.NotificarMotoboy(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  Id, I: Integer;
  Query: iQuery;
  BodyObj, PayloadObj, ResObj: TJSONObject;
  Telefone, Mensagem, CleanPhone, FullPhone: string;
  ApiToken, ApiUrl: string;
  HttpClient: THTTPClient;
  ReqStream: TStringStream;
  Headers: TNetHeaders;
  HttpResp: IHTTPResponse;
begin
  if not IsAdminSession(Req) then
  begin
    Res.Send<TJSONObject>(TJSONObject.Create.AddPair('error', 'Acesso restrito a administradores')).Status(THTTPStatus.Forbidden);
    Exit;
  end;

  Id := StrToIntDef(Req.Params.Items['id'], 0);
  if Id <= 0 then
  begin
    Res.Send<TJSONObject>(TJSONObject.Create.AddPair('error', 'Codigo do pedido invalido')).Status(THTTPStatus.BadRequest);
    Exit;
  end;

  Query := TDatabase.Query;
  Query.Add('SELECT PED_CODIGO FROM PEDIDOS WHERE PED_CODIGO = :ID');
  Query.AddParam('ID', Id);
  Query.Open;
  if Query.Dataset.IsEmpty then
  begin
    Res.Send<TJSONObject>(TJSONObject.Create.AddPair('error', 'Pedido nao encontrado')).Status(THTTPStatus.NotFound);
    Exit;
  end;

  BodyObj := ParseJsonObjectSafe(Req.Body);
  try
    Telefone := GetJsonStr(BodyObj, 'telefone', 'number', '').Trim;
    Mensagem := GetJsonStr(BodyObj, 'mensagem', 'body', '').Trim;
  finally
    BodyObj.Free;
  end;

  if Mensagem.IsEmpty then
  begin
    ResObj := TJSONObject.Create;
    ResObj.AddPair('error', 'Mensagem nao informada');
    ResObj.AddPair('fallback', TJSONBool.Create(False));
    Res.Send<TJSONObject>(ResObj).Status(THTTPStatus.BadRequest);
    Exit;
  end;

  if Telefone.IsEmpty then
  begin
    Query := TDatabase.Query;
    Query.Add('SELECT FIRST 1 ENT_TELEFONE FROM ENTREGADOR ORDER BY ENT_CODIGO');
    Query.Open;
    if not Query.Dataset.IsEmpty then
      Telefone := Query.Dataset.FieldByName('ENT_TELEFONE').AsString.Trim;
  end;

  CleanPhone := '';
  for I := 1 to Length(Telefone) do
  begin
    if CharInSet(Telefone[I], ['0'..'9']) then
      CleanPhone := CleanPhone + Telefone[I];
  end;

  if Length(CleanPhone) < 10 then
  begin
    ResObj := TJSONObject.Create;
    ResObj.AddPair('error', 'Telefone do entregador invalido ou nao informado');
    ResObj.AddPair('fallback', TJSONBool.Create(True));
    Res.Send<TJSONObject>(ResObj).Status(THTTPStatus.BadRequest);
    Exit;
  end;

  if CleanPhone.StartsWith('55') then
    FullPhone := CleanPhone
  else
    FullPhone := '55' + CleanPhone;

  ApiToken := Trim(GetEnvironmentVariable('WHATSAPP_API_TOKEN'));
  ApiUrl := Trim(GetEnvironmentVariable('WHATSAPP_API_URL'));
  if ApiUrl.IsEmpty then
    ApiUrl := 'https://api-chat.portalsoft.net.br/api/messages/send';

  if ApiToken.IsEmpty then
  begin
    ResObj := TJSONObject.Create;
    ResObj.AddPair('error', 'Integracao WhatsApp nao configurada no servidor');
    ResObj.AddPair('fallback', TJSONBool.Create(True));
    Res.Send<TJSONObject>(ResObj).Status(THTTPStatus.ServiceUnavailable);
    Exit;
  end;

  PayloadObj := TJSONObject.Create;
  ReqStream := nil;
  HttpClient := THTTPClient.Create;
  try
    PayloadObj.AddPair('number', FullPhone);
    PayloadObj.AddPair('body', Mensagem);
    ReqStream := TStringStream.Create(PayloadObj.ToJSON, TEncoding.UTF8);
    HttpClient.ConnectionTimeout := 5000;
    HttpClient.ResponseTimeout := 10000;
    SetLength(Headers, 2);
    Headers[0] := TNameValuePair.Create('Content-Type', 'application/json');
    Headers[1] := TNameValuePair.Create('Authorization', 'Bearer ' + ApiToken);

    try
      HttpResp := HttpClient.Post(ApiUrl, ReqStream, nil, Headers);
    except
      on E: Exception do
      begin
        ResObj := TJSONObject.Create;
        ResObj.AddPair('error', E.Message);
        ResObj.AddPair('fallback', TJSONBool.Create(True));
        Res.Send<TJSONObject>(ResObj).Status(THTTPStatus.BadGateway);
        Exit;
      end;
    end;

    if (HttpResp.StatusCode >= 200) and (HttpResp.StatusCode < 300) then
    begin
      ResObj := TJSONObject.Create;
      ResObj.AddPair('success', TJSONBool.Create(True));
      ResObj.AddPair('method', 'api');
      ResObj.AddPair('status', TJSONNumber.Create(HttpResp.StatusCode));
      Res.Send<TJSONObject>(ResObj).Status(THTTPStatus.OK);
    end
    else
    begin
      ResObj := TJSONObject.Create;
      ResObj.AddPair('error', 'Gateway WhatsApp retornou erro');
      ResObj.AddPair('status', TJSONNumber.Create(HttpResp.StatusCode));
      ResObj.AddPair('fallback', TJSONBool.Create(True));
      Res.Send<TJSONObject>(ResObj).Status(THTTPStatus.BadGateway);
    end;
  finally
    HttpClient.Free;
    ReqStream.Free;
    PayloadObj.Free;
  end;
end;

class procedure TPedidosController.Router;
begin
  THorse
    .Group
      .Prefix('/v1')
      .Route('/pedidos')
        .Get(Get)
        .Post(Post)
        .Put(Put)
      .&End
    .Group
      .Prefix('/v1')
      .Route('/pedidos/:id/cancelar')
        .Put(Cancelar)
      .&End
    .Group
      .Prefix('/v1')
      .Route('/pedidos/:id/notificar-motoboy')
        .Post(NotificarMotoboy)
      .&End
    .Group
      .Prefix('/v1')
      .Route('/pedidos/cliente/:id')
        .Get(GetForIDCliente)
      .&End
    .Group
      .Prefix('/v1')
      .Route('/pedidos/:id')
        .Get(GetForID)
        .Delete(Delete)
      .&End;
end;

initialization

Swagger
  .BasePath('v1')
    .Path('pedidos')
    .Tag('Pedido')
      .Get('Lista Todos(as)', 'Lista todos(as) os(as) Pedidos')
        .AddResponse(200, 'Operacao bem Sucedida')
          .Schema(TPedidos)
          .IsArray(True)
        .&End.AddResponse(400)
        .&End.AddResponse(500).&End
      .&End
      .Post('Criar Pedido', 'Cria um(a) novo(a) Pedido')
        .AddParamBody('Dados do(a) Pedido', 'Pedido')
        .Required(True)
          .Schema(TPedidos).&End
        .AddResponse(201, 'Created')
          .Schema(TPedidos).&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError).&End
        .AddResponse(500)
        .&End
      .&End
      .Put('Atualiza Pedido', 'Atualiza os dados de um(a) Pedido')
        .AddParamBody('Dados do(a) Pedido', 'Pedido')
        .Required(True)
          .Schema(TPedidos).&End
        .AddResponse(200, 'Ok')
          .Schema(TPedidos).&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError).&End
        .AddResponse(500).&End
        .&End
      .&End
    .&End
    .BasePath('v1')
      .Path('pedidos/{id}')
      .Tag('Pedido')
      .Get('Obtem um(a) Pedido')
        .AddParamPath('id', 'Id do(a) Pedido para buscar')
          .Required(True)
          .Schema(SWAG_INTEGER)
        .&End
        .AddResponse(200, 'Operacao bem Sucedida')
          .Schema(TPedidos).&End
        .AddResponse(404, 'Pedido nao encontrado(a)')
        .&End.AddResponse(400, 'BadRequest')
          .Schema(TAPIError).&End
        .AddResponse(500)
        .&End
      .&End
      .Delete('Apagar um(a) Pedido')
      .AddParamPath('id', 'id do(a) Pedido para deletar').Required(True)
        .Schema(SWAG_INTEGER).&End
        .AddResponse(404, 'Pedido nao encontrado(a)')
        .&End.AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
          .&End.AddResponse(500)
          .&End
        .&End
      .&End
    .&End
    .BasePath('v1')
      .Path('pedidos/cliente/{id}')
      .Tag('Pedido')
      .Get('Lista Todos(as)', 'Lista todos(as) os(as) Pedidos por cliente')
        .AddParamPath('id', 'Id do(a) Pedido para buscar')
          .Required(True)
          .Schema(SWAG_INTEGER)
        .&End
        .AddResponse(200, 'Operacao bem Sucedida')
          .Schema(TPedidos)
          .IsArray(True)
        .&End.AddResponse(400)
        .&End.AddResponse(500).&End
      .&End
    .&End

end.
