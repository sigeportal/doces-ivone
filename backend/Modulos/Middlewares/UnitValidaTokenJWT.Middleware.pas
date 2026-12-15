unit UnitValidaTokenJWT.Middleware;

interface

uses
  Horse,
  Horse.JWT,
  Horse.Commons,
  System.SysUtils,
  System.StrUtils,
  System.JSON,
  System.DateUtils,
  JOSE.Core.JWT,
  JOSE.Core.Builder;

procedure MiddlewareDoc(Req: THorseRequest; Res: THorseResponse; Next: TNextProc);
function GenerateCustomerTokenJWT(const ACodCliente: Integer): string;
function IsAdminSession(Req: THorseRequest): Boolean;
function GetCustomerIdFromSession(Req: THorseRequest): Integer;

implementation

const
  CUSTOMER_ISSUER = 'DocesIvone.Cliente';
  ADMIN_ISSUER = 'Portal.com';

function GenerateCustomerTokenJWT(const ACodCliente: Integer): string;
var
  LJWT: TJWT;
  SecretKey: string;
begin
  LJWT := TJWT.Create;
  try
    SecretKey := GetEnvironmentVariable('SECRET_KEY');
    LJWT.Claims.Issuer := CUSTOMER_ISSUER;
    LJWT.Claims.Subject := IntToStr(ACodCliente);
    LJWT.Claims.SetClaimOfType<string>('role', 'cliente');
    LJWT.Claims.SetClaimOfType<Integer>('cli_id', ACodCliente);
    LJWT.Claims.Expiration := IncDay(Now, 7);
    Result := TJOSE.SHA256CompactToken(SecretKey, LJWT);
  finally
    LJWT.Free;
  end;
end;

function IsAdminSession(Req: THorseRequest): Boolean;
var
  Claims: TJSONObject;
  Role, Iss: string;
begin
  Result := False;
  Claims := Req.Session<TJSONObject>;
  if not Assigned(Claims) then
    Exit;

  Role := '';
  Iss := '';
  if not Claims.TryGetValue<string>('role', Role) then
    Role := '';
  if not Claims.TryGetValue<string>('iss', Iss) then
    Iss := '';

  Role := LowerCase(Trim(Role));
  Iss := Trim(Iss);

  if (Role = 'cliente') or SameText(Iss, CUSTOMER_ISSUER) then
    Exit(False);

  Result := (Role = 'admin') or SameText(Iss, ADMIN_ISSUER);
end;

function GetCustomerIdFromSession(Req: THorseRequest): Integer;
var
  Claims: TJSONObject;
  Role, Iss, SubStr: string;
  CliId: Integer;
begin
  Result := 0;
  Claims := Req.Session<TJSONObject>;
  if not Assigned(Claims) then
    Exit;

  Role := '';
  Iss := '';
  if not Claims.TryGetValue<string>('role', Role) then
    Role := '';
  if not Claims.TryGetValue<string>('iss', Iss) then
    Iss := '';

  if (not SameText(Trim(Role), 'cliente')) and (not SameText(Trim(Iss), CUSTOMER_ISSUER)) then
    Exit(0);

  if Claims.TryGetValue<Integer>('cli_id', CliId) and (CliId > 0) then
    Exit(CliId);

  SubStr := '';
  if Claims.TryGetValue<string>('sub', SubStr) then
    Result := StrToIntDef(Trim(SubStr), 0);
end;

function IsPublicRoute(const Method, Path: string): Boolean;
begin
  if Method = 'OPTIONS' then
    Exit(True);

  if Path.StartsWith('/swagger') then
    Exit(True);

  if (Method = 'POST') and ((Path = '/v1/login') or Path.StartsWith('/v1/login/')) then
    Exit(True);

  if (Method = 'POST') and ((Path = '/v1/criausuario') or (Path = '/v1/criausuario/')) then
    Exit(True);

  if Method = 'GET' then
  begin
    if (Path = '/v1/produtos') or Path.StartsWith('/v1/produtos/') or
       (Path = '/v1/categorias') or Path.StartsWith('/v1/categorias/') or
       (Path = '/v1/adicionais') or Path.StartsWith('/v1/adicionais/') or
       (Path = '/v1/subprodutos') or Path.StartsWith('/v1/subprodutos/') or
       (Path = '/v1/horariofuncionamento') or Path.StartsWith('/v1/horariofuncionamento/') then
      Exit(True);
  end;

  Result := False;
end;

procedure SendForbidden(Res: THorseResponse; const AMsg: string);
begin
  Res.Send<TJSONObject>(TJSONObject.Create.AddPair('error', AMsg)).Status(THTTPStatus.Forbidden);
  raise EHorseCallbackInterrupted.Create(AMsg);
end;

procedure MiddlewareDoc(Req: THorseRequest; Res: THorseResponse; Next: TNextProc);
var
  Method, Path, SecretKey: string;
begin
  Method := UpperCase(Trim(Req.RawWebRequest.Method));
  Path := LowerCase(Trim(Req.RawWebRequest.PathInfo));

  if IsPublicRoute(Method, Path) then
  begin
    Next;
    Exit;
  end;

  SecretKey := GetEnvironmentVariable('SECRET_KEY');

  HorseJWT(SecretKey)(
    Req,
    Res,
    procedure
    var
      CliId, TargetId: Integer;
      Rest: string;
    begin
      if IsAdminSession(Req) then
      begin
        Next;
        Exit;
      end;

      CliId := GetCustomerIdFromSession(Req);
      if CliId <= 0 then
      begin
        SendForbidden(Res, 'Token sem permissao');
        Exit;
      end;

      if (Method = 'GET') and Path.StartsWith('/v1/pedidos/cliente/') then
      begin
        Rest := Copy(Path, Length('/v1/pedidos/cliente/') + 1, MaxInt);
        Rest := Trim(Rest);
        if Rest.EndsWith('/') then
          Rest := Copy(Rest, 1, Length(Rest) - 1);
        TargetId := StrToIntDef(Rest, -1);
        if (TargetId > 0) and (TargetId = CliId) then
          Next
        else
          SendForbidden(Res, 'Acesso negado a pedidos de outro cliente');
        Exit;
      end;

      if (Method = 'POST') and ((Path = '/v1/pedidos') or (Path = '/v1/pedidos/')) then
      begin
        Next;
        Exit;
      end;

      if (Method = 'PUT') and ((Path = '/v1/clientes') or (Path = '/v1/clientes/')) then
      begin
        Next;
        Exit;
      end;

      SendForbidden(Res, 'Acesso restrito a administradores');
    end
  );
end;

end.
